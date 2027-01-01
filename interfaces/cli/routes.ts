import type { Developer, WorkspaceDeveloper } from "@friction/access";
import type { PermissionRefused } from "@friction/access/core";
import { resolveWorkspace } from "@friction/workspaces";
import { ByteSize, Effect, Schema, Struct } from "effect";
import { HttpIncomingMessage, HttpServerRequest } from "effect/http";
import type { SqlClient, SqlError } from "effect/sql";
import type { Actions, Contract } from "./contract.ts";
import type { WorkspaceSelection } from "./workspaces/contract.ts";

/** Failures that no developer can act on. The CLI needs words for any other failure. */
type Unexpected = PermissionRefused | SqlError.SqlError | Schema.SchemaError;

type Answer<A, E> = Effect.Effect<A, E, SqlClient.SqlClient>;

export interface Route<Failure> {
  path: `/${string}`;
  failure: Schema.ConstraintCodec<Failure, unknown>;
  /** Fails when the request isn't one that the contract describes. */
  read: Effect.Effect<Asked<NoInfer<Failure>>, unknown, HttpServerRequest.HttpServerRequest>;
}
interface Asked<Failure> {
  action: string;
  answer: (developer: Developer) => Answer<unknown, Failure | Unexpected>;
}

/** Answers each action. The compiler holds it to the contract, and nothing checks it at runtime. */
type Handlers<A extends Actions<keyof A>, Failure> = {
  readonly [Name in keyof A]: (
    request: A[Name]["request"]["Type"],
  ) => Answer<A[Name]["response"]["Encoded"], Failure | Unexpected>;
};

/** Answers one area's requests. */
export function route<A extends Actions<keyof A>, Failure>(
  contract: Contract<A, Failure>,
  handlers: (developer: Developer) => Handlers<A, NoInfer<Failure>>,
) {
  return answering(contract, (developer) => Effect.succeed(handlers(developer)));
}

type InWorkspace<Names extends PropertyKey> = Readonly<
  Record<Names, { request: { Type: { selection: typeof WorkspaceSelection.Type } } }>
>;

/**
 * Answers requests that each select a Workspace, for the developer at work there. A wrong selection
 * is reported before the rest.
 */
export function workspaceRoute<A extends Actions<keyof A> & InWorkspace<keyof A>, Failure>(
  contract: Contract<A, Failure>,
  handlers: (
    developer: WorkspaceDeveloper,
    workspace: Effect.Success<ReturnType<typeof resolveWorkspace>>,
  ) => Handlers<A, NoInfer<Failure>>,
) {
  return answering(contract, (developer, { selection }) =>
    Effect.map(resolveWorkspace(developer, selection), (workspace) =>
      handlers(developer.in(workspace.id), workspace),
    ),
  );
}

function answering<A extends Actions<keyof A>, Failure, E>(
  { path, actions, failure }: Contract<A, Failure>,
  prepare: (
    developer: Developer,
    request: A[keyof A]["request"]["Type"],
  ) => Answer<Handlers<A, Failure>, E>,
) {
  const Body = Schema.StructWithRest(
    Schema.Struct({ action: Schema.Literals(Struct.keys(actions)) }),
    [Schema.Record(Schema.String, Schema.Unknown)],
  );
  const readBody = HttpServerRequest.schemaBodyJson(Body).pipe(
    Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.kilobytes(16)),
  );

  const readRequest = Effect.fn(function* <Name extends keyof A & string>(
    action: Name,
    given: Record<string, unknown>,
  ) {
    const schema = actions[action].request;
    // A Struct without fields lets every property through, whatever the options say.
    if (Object.keys(given).some((property) => !Object.hasOwn(schema.fields, property)))
      return yield* Effect.fail("Unknown property.");
    const request = yield* Schema.decodeUnknownEffect(schema, { onExcessProperty: "error" })(given);
    const answer = (developer: Developer) =>
      Effect.flatMap(prepare(developer, request), (handlers) => handlers[action](request));
    return { action, answer };
  });

  const read = Effect.flatMap(readBody, ({ action, ...given }) => readRequest(action, given));
  return { path, failure, read };
}
