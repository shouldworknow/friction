import { randomUUID } from "node:crypto";
import { createDatabase, query } from "@friction/database";
import { Effect } from "effect";
import type { Compilable, Selectable } from "kysely";
import type { Grant } from "../core/grant.ts";
import type { DB } from "./database.d.ts";

const db = createDatabase<DB>();
const grantColumns = ["id", "workspace_id", "client", "granted_at", "last_used_at"] as const;
type GrantRow = Omit<Selectable<DB["workspace_grants"]>, "token_hash">;

function grants(builder: Compilable<GrantRow>) {
  return Effect.map(query(builder), (rows) =>
    rows.map((row): Grant => ({
      id: row.id,
      workspaceId: row.workspace_id,
      client: row.client,
      grantedAt: row.granted_at.toISOString(),
      lastUsedAt: row.last_used_at?.toISOString() ?? null,
    })),
  );
}

export const grantAccess = Effect.fn(function* (
  workspaceId: string,
  client: string,
  tokenHash: string,
) {
  const id = randomUUID();
  const [grant] = yield* grants(
    db
      .insertInto("workspace_grants")
      .values({ id, workspace_id: workspaceId, client, token_hash: tokenHash })
      // Return the winner even when another transaction just granted access.
      .onConflict((conflict) =>
        conflict.columns(["workspace_id", "client"]).doUpdateSet({ client }),
      )
      .returning(grantColumns),
  );
  if (!grant) return yield* Effect.die(new Error("INSERT returned no grant"));
  return { grant, created: grant.id === id };
});

export function listAccess(workspaceId: string, client?: string) {
  const all = db
    .selectFrom("workspace_grants")
    .select(grantColumns)
    .where("workspace_id", "=", workspaceId)
    .orderBy("client");
  return grants(client === undefined ? all : all.where("client", "=", client));
}

export const findAccess = Effect.fn(function* (tokenHash: string) {
  const [grant] = yield* grants(
    db.selectFrom("workspace_grants").select(grantColumns).where("token_hash", "=", tokenHash),
  );
  return grant;
});

export const revokeAccess = Effect.fn(function* (workspaceId: string, client: string) {
  const [grant] = yield* grants(
    db
      .deleteFrom("workspace_grants")
      .where("workspace_id", "=", workspaceId)
      .where("client", "=", client)
      .returning(grantColumns),
  );
  return grant;
});

export const recordAccess = Effect.fn(function* (grantId: string) {
  const rows = yield* query(
    db
      .updateTable("workspace_grants")
      .set({ last_used_at: db.fn<Date>("clock_timestamp") })
      .where("id", "=", grantId)
      .returning("id"),
  );
  return rows.length === 1;
});

// Lock against revocation without blocking last-use updates.
export function lockGrantKeys(workspaceId: string) {
  return query(
    db
      .selectFrom("workspace_grants")
      .select(["id", "client"])
      .where("workspace_id", "=", workspaceId)
      .orderBy("client")
      .forKeyShare(),
  );
}
