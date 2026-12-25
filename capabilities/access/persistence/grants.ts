import { randomUUID } from "node:crypto";
import { createDatabase, query } from "@friction/database";
import { actFor } from "@friction/database/isolation";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import type { Compilable, Selectable } from "kysely";
import type { AuthorizedWorkspaceId } from "../core/authorized-workspace.ts";
import type { Grant } from "../core/grant.ts";
import type { DB } from "./database.d.ts";

// A statement that names a Workspace only compiles with the ID a permission check returned.
type Tables = {
  workspace_grants: Omit<DB["workspace_grants"], "workspace_id"> & {
    workspace_id: AuthorizedWorkspaceId;
  };
};

const db = createDatabase<Tables>();
const grantColumns = ["id", "workspace_id", "client", "granted_at", "last_used_at"] as const;
type GrantRow = Omit<Selectable<Tables["workspace_grants"]>, "token_hash">;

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
  workspaceId: AuthorizedWorkspaceId,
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

export function listAccess(workspaceId: AuthorizedWorkspaceId, client?: string) {
  const all = db
    .selectFrom("workspace_grants")
    .select(grantColumns)
    .where("workspace_id", "=", workspaceId)
    .orderBy("client");
  return grants(client === undefined ? all : all.where("client", "=", client));
}

const findAccess = Effect.fn(function* (tokenHash: string) {
  const [grant] = yield* grants(
    db.selectFrom("workspace_grants").select(grantColumns).where("token_hash", "=", tokenHash),
  );
  return grant;
});

/** The IDs of the grants whose saved credential has the given digest. */
export const matchingGrants = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  credentials: readonly { readonly id: string; readonly digest: string }[],
) {
  const rows = yield* query(
    db
      .selectFrom("workspace_grants")
      .select("id")
      .where("workspace_id", "=", workspaceId)
      .where((eb) =>
        eb.or(credentials.map(({ id, digest }) => eb.and({ id, token_hash: digest }))),
      ),
  );
  return new Set(rows.map(({ id }) => id));
});

// No Workspace has this ID.
const noWorkspace = "00000000-0000-0000-0000-000000000000";

// Until its grant is found, a credential has no Workspace to act for.
export const authenticate = Effect.fn(function* (tokenHash: string) {
  const client = yield* SqlClient.SqlClient;
  return yield* client.withTransaction(
    Effect.gen(function* () {
      yield* actFor(noWorkspace);
      yield* client`select set_config('friction.token_hash', ${tokenHash}, true)`;
      return yield* findAccess(tokenHash);
    }),
  );
});

export const revokeAccess = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  client: string,
) {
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
export function lockGrantKeys(workspaceId: AuthorizedWorkspaceId) {
  return query(
    db
      .selectFrom("workspace_grants")
      .select(["id", "client"])
      .where("workspace_id", "=", workspaceId)
      .orderBy("client")
      .forKeyShare(),
  );
}
