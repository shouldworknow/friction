import type { SqlClient } from "effect/sql";
import { Brand, Context, Effect, Schema } from "effect";
import type { AuthorizedWorkspaceId } from "../core/authorized-workspace.ts";
import { PermissionRefused } from "../core/errors.ts";

const brand = Symbol("authorization");
type Kind = "read" | "developer" | "installation";
type Permission<K extends Kind, A extends string> = {
  readonly [brand]: { readonly kind: K; readonly action: A };
};
export type ReadAuthorization<A extends string> = Permission<"read", A>;
export type DeveloperAuthorization<A extends string> = Permission<"developer", A>;
export type InstallationAuthorization<A extends string> = Permission<"installation", A>;

export const authorized = Brand.nominal<AuthorizedWorkspaceId>();

/**
 * What a read tool tells the agent when it can't answer. MCP sends an Error's message
 * as written, where a plain string would arrive quoted and escaped.
 */
export class Advice extends Schema.Error<Advice>("Advice")({ message: Schema.String }) {}

// Read tools supply their action and query. Access selects the Workspace from the grant.
// Both fail with advice for the agent, which is all that a tool can return.
export class WorkspaceRead extends Context.Service<
  WorkspaceRead,
  <Action extends string, A>(
    action: Action,
    query: (permission: ReadAuthorization<Action>) => Effect.Effect<A, Advice, SqlClient.SqlClient>,
  ) => Effect.Effect<A, Advice>
>()("@friction/access/WorkspaceRead") {}

type Scope = { kind: Kind; action: string; workspaceId?: string };

// Each request has its own registry. Copies have no entry, overlapping requests
// cannot borrow entries and closing invalidates even inherited child contexts.
const currentRequest = Context.Reference<object>("@friction/access/request", {
  defaultValue: () => ({}),
});
const registries = new WeakMap<object, WeakMap<object, Scope>>();

export function authorizationRequest() {
  const request = {};
  registries.set(request, new WeakMap());
  function issue<K extends Kind, A extends string>(
    kind: K,
    action: A,
    workspaceId?: string,
  ): Permission<K, A> {
    const permission = Object.freeze({ [brand]: Object.freeze({ kind, action }) });
    registries.get(request)?.set(permission, {
      kind,
      action,
      ...(workspaceId === undefined ? {} : { workspaceId }),
    });
    return permission;
  }
  return {
    read: <A extends string>(workspaceId: string, action: A) => issue("read", action, workspaceId),
    developer: {
      installation: <A extends string>(action: A) => issue("installation", action),
      authorize: <A extends string>(action: A, workspaceId: string) =>
        issue("developer", action, workspaceId),
    },
    provide: Effect.provideService(currentRequest, request),
    close: () => {
      registries.delete(request);
    },
  };
}

export function withRequest<A, E, R>(
  operation: (request: ReturnType<typeof authorizationRequest>) => Effect.Effect<A, E, R>,
) {
  return Effect.acquireUseRelease(
    Effect.sync(authorizationRequest),
    (request) => request.provide(Effect.suspend(() => operation(request))),
    (request) => Effect.sync(request.close),
  );
}

function check(permission: object, kind: Kind, action: string) {
  return Effect.map(currentRequest, (request) => {
    const grant = registries.get(request)?.get(permission);
    return grant?.kind === kind && grant.action === action ? grant : undefined;
  });
}

export function requireInstallation<A extends string>(
  permission: InstallationAuthorization<NoInfer<A>>,
  action: A,
) {
  return Effect.flatMap(check(permission, "installation", action), (grant) =>
    grant ? Effect.void : Effect.fail(new PermissionRefused()),
  );
}

export function requireDeveloper<A extends string>(
  permission: DeveloperAuthorization<NoInfer<A>>,
  action: A,
) {
  return Effect.flatMap(check(permission, "developer", action), (grant) => {
    const id = grant?.workspaceId;
    return id ? Effect.succeed(authorized(id)) : Effect.fail(new PermissionRefused());
  });
}

export function requireRead<A extends string>(
  permission: ReadAuthorization<NoInfer<A>>,
  action: A,
) {
  return Effect.flatMap(check(permission, "read", action), (grant) => {
    const id = grant?.workspaceId;
    return id ? Effect.succeed(authorized(id)) : Effect.fail(new PermissionRefused());
  });
}
