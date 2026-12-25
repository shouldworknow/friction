import { requireDeveloper, type DeveloperAuthorization } from "./authorization.ts";
import { inWorkspace, readingWorkspace } from "./isolation.ts";
import { Effect } from "effect";
import type { AuthorizedWorkspaceId } from "../core/authorized-workspace.ts";
import type { CredentialNotRemoved, CredentialNotStored } from "../core/errors.ts";
import { grantAccess, listAccess, matchingGrants, revokeAccess } from "../persistence/grants.ts";

export interface GrantCredentials {
  issue(): { digest: string; save(id: string): Effect.Effect<void, CredentialNotStored> };
  remove(id: string): Effect.Effect<void, CredentialNotRemoved>;
  inspect(
    id: string,
  ): { state: "missing" | "invalid" } | { state: "ready"; digest: string; bearer: string };
}

const inspected = Effect.fn(function* (
  credentials: GrantCredentials,
  workspaceId: AuthorizedWorkspaceId,
  client?: string,
) {
  const grants = yield* listAccess(workspaceId, client);
  const inspections = grants.map((grant) => ({ grant, credential: credentials.inspect(grant.id) }));

  const ready = inspections.flatMap(({ grant, credential }) =>
    credential.state === "ready" ? [{ id: grant.id, digest: credential.digest }] : [],
  );
  const valid = yield* matchingGrants(workspaceId, ready);
  return inspections.map(({ grant, credential }) =>
    credential.state === "ready" && !valid.has(grant.id)
      ? { grant, credential: { state: "invalid" } as const }
      : { grant, credential },
  );
});

function savedGrants(
  credentials: GrantCredentials,
  workspaceId: AuthorizedWorkspaceId,
  client?: string,
) {
  return readingWorkspace(workspaceId, inspected(credentials, workspaceId, client));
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
