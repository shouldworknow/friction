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

const inspectCredential = Effect.fn(function* (credentials: GrantCredentials, grant: Grant) {
  const credential = credentials.inspect(grant.id);
  if (credential.state !== "ready") return credential;
  const saved = yield* findAccess(credential.digest);
  if (saved?.id !== grant.id) return { state: "invalid" } as const;
  return credential;
});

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

  const bearer = Effect.fn(function* (
    permission: DeveloperAuthorization<"access.bearer">,
    client: string,
  ) {
    const workspaceId = yield* requireDeveloper(permission, "access.bearer");
    const [grant] = yield* listAccess(workspaceId, client);
    if (!grant) return undefined;
    const credential = yield* inspectCredential(credentials, grant);
    return credential.state === "ready" ? credential.bearer : undefined;
  });

  const list = Effect.fn(function* (
    permission: DeveloperAuthorization<"access.list">,
    client?: string,
  ) {
    const workspaceId = yield* requireDeveloper(permission, "access.list");
    const grants = yield* listAccess(workspaceId, client);
    return yield* Effect.forEach(grants, (grant) =>
      Effect.map(inspectCredential(credentials, grant), ({ state }) => ({
        client: grant.client,
        grantedAt: grant.grantedAt,
        lastUsedAt: grant.lastUsedAt,
        credential: state,
      })),
    );
  });

  return { grant: createGrant, revoke, list, bearer };
}
