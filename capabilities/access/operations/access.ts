import { Effect, Result } from "effect";
import { authorized, type Developer, type Reader, withRequest } from "./authorization.ts";
import { AccessDenied, DeveloperNotAuthenticated } from "../core/errors.ts";
import { inWorkspace } from "./isolation.ts";
import { authenticate, recordAccess } from "../persistence/grants.ts";
import { type GrantCredentials, grantOperations } from "./grants.ts";

interface Credentials extends GrantCredentials {
  verifyDeveloper(authorization: string | undefined): boolean;
  verify(authorization: string | undefined): { id: string; digest: string } | undefined;
}

/**
 * Runs an operation for the developer. Only for a request the application has checked by other
 * means, such as one from a browser it let in.
 */
export function asDeveloper<A, E, R>(operation: (developer: Developer) => Effect.Effect<A, E, R>) {
  return withRequest(({ developer }) => operation(developer));
}

export function createAccess(credentials: Credentials) {
  const authenticateDeveloper = Effect.fn(function* <A, E, R>(
    authorization: string | undefined,
    operation: (developer: Developer) => Effect.Effect<A, E, R>,
  ) {
    if (!credentials.verifyDeveloper(authorization))
      return yield* Effect.fail(new DeveloperNotAuthenticated());
    return yield* asDeveloper(operation);
  });

  const read = Effect.fn(function* <A, E, R>(
    authorization: string | undefined,
    operation: (reader: Reader) => Effect.Effect<A, E, R>,
  ) {
    const credential = credentials.verify(authorization);
    if (!credential) return yield* Effect.fail(new AccessDenied());
    const grant = yield* authenticate(credential.digest);
    if (!grant || grant.id !== credential.id) return yield* Effect.fail(new AccessDenied());
    const result = yield* Effect.result(
      withRequest(({ readerIn }) => operation(readerIn(grant.workspaceId))),
    );
    // Both values and errors can contain Workspace data. Recheck the original grant.
    const active = Result.isSuccess(result)
      ? yield* inWorkspace(authorized(grant.workspaceId), recordAccess(grant.id))
      : (yield* authenticate(credential.digest))?.id === grant.id;
    if (!active) return yield* Effect.fail(new AccessDenied());
    return yield* Effect.fromResult(result);
  });

  return { authenticateDeveloper, read, grants: grantOperations(credentials) };
}

export type Access = ReturnType<typeof createAccess>;
export type AsDeveloper = typeof asDeveloper;
