import { requireDeveloper, type DeveloperAuthorization } from "./authorization.ts";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import type { Grant } from "../core/grant.ts";
import { findAccess, grantAccess, listAccess, revokeAccess } from "../persistence/grants.ts";

export interface GrantCredentials {
  issue(): { digest: string; save(id: string): Effect.Effect<void, string> };
  remove(id: string): Effect.Effect<void, string>;
  inspect(
    id: string,
  ): { state: "missing" | "invalid" } | { state: "ready"; digest: string; bearer: string };
}

export function developerOperations(credentials: GrantCredentials) {
  const createGrant = Effect.fn(function* (
    permission: DeveloperAuthorization<"access.grant">,
    client: string,
  ) {
    const workspaceId = yield* requireDeveloper(permission, "access.grant");
    const sql = yield* SqlClient.SqlClient;
    return yield* sql.withTransaction(
      Effect.gen(function* () {
        const credential = credentials.issue();
        const { grant, created } = yield* grantAccess(workspaceId, client, credential.digest);
        if (created) yield* credential.save(grant.id);
        return created;
      }),
    );
  });

  const revoke = Effect.fn(function* (
    permission: DeveloperAuthorization<"access.revoke">,
    client: string,
  ) {
    const workspaceId = yield* requireDeveloper(permission, "access.revoke");
    const removed = yield* revokeAccess(workspaceId, client);
    if (removed) yield* credentials.remove(removed.id);
    return !!removed;
  });

  const inspect = Effect.fn(function* (grant: Grant) {
    const value = credentials.inspect(grant.id);
    if (value.state !== "ready") return value;
    const saved = yield* findAccess(value.digest);
    if (saved?.id !== grant.id) return { state: "invalid" } as const;
    return value;
  });

  const bearer = Effect.fn(function* (
    permission: DeveloperAuthorization<"access.bearer">,
    client: string,
  ) {
    const workspaceId = yield* requireDeveloper(permission, "access.bearer");
    const grants = yield* listAccess(workspaceId, client);
    if (!grants[0]) return undefined;
    const value = yield* inspect(grants[0]);
    return value.state === "ready" ? value.bearer : undefined;
  });

  const list = Effect.fn(function* (
    permission: DeveloperAuthorization<"access.list">,
    client?: string,
  ) {
    const workspaceId = yield* requireDeveloper(permission, "access.list");
    const grants = yield* listAccess(workspaceId, client);
    return yield* Effect.forEach(grants, (grant) =>
      Effect.map(inspect(grant), ({ state }) => ({
        client: grant.client,
        grantedAt: grant.grantedAt,
        lastUsedAt: grant.lastUsedAt,
        credential: state,
      })),
    );
  });
  return { grant: createGrant, revoke, list, bearer };
}
