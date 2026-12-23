import { Effect } from "effect";
import {
  accessDenied,
  withRequest,
  type authorizationRequest,
  type ReadAuthorization,
} from "./authorization.ts";
import { findAccess, recordAccess } from "../persistence/grants.ts";
import { developerOperations, type GrantCredentials } from "./grants.ts";

interface Credentials extends GrantCredentials {
  verifyDeveloper(authorization: string | undefined): boolean;
  verify(authorization: string | undefined): { id: string; digest: string } | undefined;
}

export type DeveloperPermissions = ReturnType<typeof authorizationRequest>["developer"];
export type DeveloperAuthenticator = ReturnType<typeof createDeveloperAuthenticator>;

export function createDeveloperAuthenticator(credentials: Pick<Credentials, "verifyDeveloper">) {
  return Effect.fn(function* <A, E, R>(
    authorization: string | undefined,
    operation: (developer: DeveloperPermissions) => Effect.Effect<A, E, R>,
  ) {
    if (!credentials.verifyDeveloper(authorization)) return undefined;
    return yield* withRequest(({ developer }) => operation(developer));
  });
}

export function createAccess(credentials: Credentials) {
  const grants = developerOperations(credentials);
  const authenticate = createDeveloperAuthenticator(credentials);
  const authenticateDeveloper = <A, E, R>(
    authorization: string | undefined,
    operation: (developer: Developer) => Effect.Effect<A, E, R>,
  ) => authenticate(authorization, (developer) => operation({ ...grants, ...developer }));

  const read = Effect.fn(function* <Action extends string, A, E, R>(
    authorization: string | undefined,
    action: Action,
    operation: (permission: ReadAuthorization<Action>) => Effect.Effect<A, E, R>,
  ) {
    const credential = credentials.verify(authorization);
    if (!credential) return yield* Effect.fail(accessDenied);
    const grant = yield* findAccess(credential.digest);
    if (!grant || grant.id !== credential.id) return yield* Effect.fail(accessDenied);
    const result = yield* Effect.result(
      withRequest((request) => operation(request.read(grant.workspaceId, action))),
    );
    // Both values and errors can contain Workspace data. Recheck the original grant.
    if (!(yield* recordAccess(grant.id))) return yield* Effect.fail(accessDenied);
    return yield* Effect.fromResult(result);
  });

  return { authenticateDeveloper, read };
}

export type Access = ReturnType<typeof createAccess>;
export type Developer = ReturnType<typeof developerOperations> & DeveloperPermissions;
