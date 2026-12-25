import { requireDeveloper, type DeveloperAuthorization } from "./authorization.ts";
import { inWorkspace, readingWorkspace } from "./isolation.ts";
import { Effect } from "effect";
import type { AuthorizedWorkspaceId } from "../core/authorized-workspace.ts";
import type { CredentialNotRemoved, CredentialNotStored } from "../core/errors.ts";
import type { Grant } from "../core/grant.ts";
import { findAccess, grantAccess, listAccess, revokeAccess } from "../persistence/grants.ts";

export interface GrantCredentials {
  issue(): { digest: string; save(id: string): Effect.Effect<void, CredentialNotStored> };
  remove(id: string): Effect.Effect<void, CredentialNotRemoved>;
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

function savedGrants(
  credentials: GrantCredentials,
  workspaceId: AuthorizedWorkspaceId,
  client?: string,
) {
  const inspect = (grant: Grant) =>
    Effect.map(inspectCredential(credentials, grant), (credential) => ({ grant, credential }));
  return readingWorkspace(
    workspaceId,
    Effect.flatMap(listAccess(workspaceId, client), Effect.forEach(inspect)),
  );
}

export function developerOperations(credentials: GrantCredentials) {
  const createGrant = Effect.fn(function* (
    permission: DeveloperAuthorization<"access.grant">,
    client: string,
  ) {
    const workspaceId = yield* requireDeveloper(permission, "access.grant");
    return yield* inWorkspace(
      workspaceId,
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
    const removed = yield* inWorkspace(workspaceId, revokeAccess(workspaceId, client));
    if (removed) yield* credentials.remove(removed.id);
    return !!removed;
  });

  const bearer = Effect.fn(function* (
    permission: DeveloperAuthorization<"access.bearer">,
    client: string,
  ) {
    const workspaceId = yield* requireDeveloper(permission, "access.bearer");
    const [saved] = yield* savedGrants(credentials, workspaceId, client);
    return saved?.credential.state === "ready" ? saved.credential.bearer : undefined;
  });

  const list = Effect.fn(function* (
    permission: DeveloperAuthorization<"access.list">,
    client?: string,
  ) {
    const workspaceId = yield* requireDeveloper(permission, "access.list");
    const saved = yield* savedGrants(credentials, workspaceId, client);
    return saved.map(({ grant, credential }) => ({
      client: grant.client,
      grantedAt: grant.grantedAt,
      lastUsedAt: grant.lastUsedAt,
      credential: credential.state,
    }));
  });

  return { grant: createGrant, revoke, list, bearer };
}
