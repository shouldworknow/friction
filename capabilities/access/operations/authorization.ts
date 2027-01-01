import type { SqlClient } from "effect/sql";
import { Brand, Context, Effect, Schema } from "effect";
import type { AuthorizedWorkspaceId } from "../core/authorized-workspace.ts";
import { PermissionRefused } from "../core/errors.ts";
import { type ActionOf, allows, type Caller } from "../core/policy.ts";

const caller = Symbol("caller");
type Identity<C extends Caller> = { readonly [caller]: C };

/** The developer whom Access let in, for one request. Any Workspace is theirs to work in. */
export interface Developer extends Identity<"developer"> {
  /** The same developer, at work in this Workspace alone. */
  readonly in: (workspaceId: string) => WorkspaceDeveloper;
}
/** The developer at work in one Workspace, for one request. */
export type WorkspaceDeveloper = Identity<"workspaceDeveloper">;
/** An agent that reads the Workspace its grant names, for one request. */
export type Reader = Identity<"reader">;

export const authorized = Brand.nominal<AuthorizedWorkspaceId>();

/**
 * What a read tool tells the agent when it can't answer. MCP sends an Error's message
 * as written, where a plain string would arrive quoted and escaped.
 */
export class Advice extends Schema.Error<Advice>("Advice")({ message: Schema.String }) {}

// Read tools supply their query. Access finds out from the grant who is reading, and where.
// Both fail with advice for the agent, which is all that a tool can return.
export class WorkspaceRead extends Context.Service<
  WorkspaceRead,
  <A>(
    query: (reader: Reader) => Effect.Effect<A, Advice, SqlClient.SqlClient>,
  ) => Effect.Effect<A, Advice>
>()("@friction/access/WorkspaceRead") {}

type Entry = { readonly caller: Caller; readonly workspaceId?: string };

// Each request has its own registry. A copied identity has no entry, though a copied developer can
// still start work in a Workspace. Overlapping requests cannot borrow entries and closing
// invalidates even inherited child contexts.
const currentRequest = Context.Reference<object>("@friction/access/request", {
  defaultValue: () => ({}),
});
const registries = new WeakMap<object, WeakMap<object, Entry>>();

export function identifiedRequest() {
  const request = {};
  registries.set(request, new WeakMap());
  function issue<I extends object>(identity: I, entry: Entry): I {
    registries.get(request)?.set(Object.freeze(identity), entry);
    return identity;
  }
  const inWorkspace = <C extends "workspaceDeveloper" | "reader">(kind: C, workspaceId: string) =>
    issue<Identity<C>>({ [caller]: kind }, { caller: kind, workspaceId });
  const developer = issue<Developer>(
    { [caller]: "developer", in: (workspaceId) => inWorkspace("workspaceDeveloper", workspaceId) },
    { caller: "developer" },
  );
  return {
    developer,
    readerIn: (workspaceId: string) => inWorkspace("reader", workspaceId),
    provide: Effect.provideService(currentRequest, request),
    close: () => {
      registries.delete(request);
    },
  };
}

export function withRequest<A, E, R>(
  operation: (request: ReturnType<typeof identifiedRequest>) => Effect.Effect<A, E, R>,
) {
  return Effect.acquireUseRelease(
    Effect.sync(identifiedRequest),
    (request) => request.provide(Effect.suspend(() => operation(request))),
    (request) => Effect.sync(request.close),
  );
}

/** Finds who is asking in this request, and refuses them anything that the policy doesn't allow. */
function check<C extends Caller>(identity: Identity<C>, expected: C, action: ActionOf<C>) {
  return Effect.flatMap(currentRequest, (request) => {
    const entry = registries.get(request)?.get(identity);
    return entry?.caller === expected && allows(expected, action)
      ? Effect.succeed(entry)
      : Effect.fail(new PermissionRefused());
  });
}

function checkInWorkspace<C extends "workspaceDeveloper" | "reader">(
  identity: Identity<C>,
  expected: C,
  action: ActionOf<C>,
) {
  return Effect.flatMap(check(identity, expected, action), ({ workspaceId }) =>
    workspaceId ? Effect.succeed(authorized(workspaceId)) : Effect.fail(new PermissionRefused()),
  );
}

/** Checks that the developer may do this in the installation. */
export const requireDeveloper = (developer: Developer, action: ActionOf<"developer">) =>
  Effect.asVoid(check(developer, "developer", action));

/** Checks that the developer may do this in the Workspace, and answers with its ID. */
export const requireWorkspaceDeveloper = (
  developer: WorkspaceDeveloper,
  action: ActionOf<"workspaceDeveloper">,
) => checkInWorkspace(developer, "workspaceDeveloper", action);

/** Checks that an agent's grant allows this, and answers with the ID of its Workspace. */
export const requireReader = (reader: Reader, action: ActionOf<"reader">) =>
  checkInWorkspace(reader, "reader", action);
