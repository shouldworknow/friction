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

export function createAccess(credentials: Credentials) {
  const grants = developerOperations(credentials);
  const authenticateDeveloper = Effect.fn(function* <A, E, R>(
    authorization: string | undefined,
    operation: (developer: Developer) => Effect.Effect<A, E, R>,
  ) {
    if (!credentials.verifyDeveloper(authorization)) return undefined;
    return yield* withRequest(({ developer }) => operation({ ...grants, ...developer }));
  });

  const read = Effect.fn(function* <Action extends string, A, E, R>(
    authorization: string | undefined,
    action: Action,
    operation: (permission: ReadAuthorization<Action>) => Effect.Effect<A, E, R>,
  ) {
    const credential = credentials.verify(authorization);
    if (!credential) return yield* Effect.fail(accessDenied);
    const grant = yield* findAccess(credential.digest);
    if (!grant || grant.id !== credential.id) return yield* Effect.fail(accessDenied);
    const result = yield* withRequest((request) =>
      operation(request.read(grant.workspaceId, action)),
    );
    // The read-only snapshot has ended. A replacement grant cannot release this result.
    if (!(yield* recordAccess(grant.id))) return yield* Effect.fail(accessDenied);
    return result;
  });

  return { authenticateDeveloper, read };
}

export type Access = ReturnType<typeof createAccess>;
export type Developer = ReturnType<typeof developerOperations> &
  ReturnType<typeof authorizationRequest>["developer"];
