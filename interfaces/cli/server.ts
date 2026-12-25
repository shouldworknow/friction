import { SourcesRequest, SourcesResponse, sourcesPath, SourceFailure } from "./sources/contract.ts";
import { manageSources } from "./sources/server.ts";
import { ImportFailure, ImportRequest, ImportResponse, importPath } from "./import/contract.ts";
import { importService } from "./import/server.ts";
import type { Access, Developer } from "@friction/access";
import type { PermissionRefused } from "@friction/access/core";
import { logUnexpected } from "@friction/diagnostics";
import { ByteSize, Effect, Layer, Option, Schema } from "effect";
import {
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse as Response,
  HttpIncomingMessage,
} from "effect/http";
import { SqlClient, type SqlError } from "effect/sql";
import { Operation, path, WorkspaceFailure, WorkspacesResponse } from "./workspaces/contract.ts";
import { manageWorkspaces } from "./workspaces/server.ts";
import { AccessFailure, accessPath, AccessRequest, AccessResponse } from "./access/contract.ts";
import { manageAccess } from "./access/server.ts";

interface Options {
  acceptRequest: (request: HttpServerRequest.HttpServerRequest) => boolean;
  authenticate: Access["authenticateDeveloper"];
  sql: SqlClient.SqlClient;
}

/** Failures that no developer can act on. The CLI needs words for any other failure. */
type Unexpected = PermissionRefused | SqlError.SqlError | Schema.SchemaError;

interface Route<Input extends { action: string }, Output, Failure> {
  path: `/${string}`;
  request: Schema.ConstraintDecoder<Input>;
  /** What the CLI can read. The compiler holds `handle` to it, and nothing checks it at runtime. */
  response: { Encoded: Output };
  /** What the CLI can explain. */
  failure: Schema.ConstraintCodec<Failure>;
  handle: (
    input: Input,
    developer: Developer,
  ) => Effect.Effect<NoInfer<Output>, NoInfer<Failure> | Unexpected, SqlClient.SqlClient>;
}

export const cliRoutes = Effect.fn(function* (options: Options) {
  const imports = yield* importService();
  return Layer.mergeAll(
    developerRoute(options, {
      path,
      request: Operation,
      response: WorkspacesResponse,
      failure: WorkspaceFailure,
      handle: manageWorkspaces,
    }),
    developerRoute(options, {
      path: sourcesPath,
      request: SourcesRequest,
      response: SourcesResponse,
      failure: SourceFailure,
      handle: manageSources,
    }),
    developerRoute(options, {
      path: importPath,
      request: ImportRequest,
      response: ImportResponse,
      failure: ImportFailure,
      handle: imports,
    }),
    developerRoute(options, {
      path: accessPath,
      request: AccessRequest,
      response: AccessResponse,
      failure: AccessFailure,
      handle: manageAccess,
    }),
  );
});

/** Refuses with an explanation. A failure that the CLI explains is sent as `failure` instead. */
function refuse(status: number, error: string) {
  return Response.jsonUnsafe({ error }, { status });
}

const unexpected =
  "Friction failed unexpectedly. Look for the error in the terminal that runs the server.";

const unreadable =
  "Could not read the request. Friction and the CLI may be different versions. Restart the server and retry.";

function readBody<Input>(schema: Schema.ConstraintDecoder<Input>) {
  return HttpServerRequest.schemaBodyJson(schema, { onExcessProperty: "error" }).pipe(
    Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.kilobytes(16)),
    Effect.option,
  );
}

function developerRoute<Input extends { action: string }, Output, Failure>(
  { acceptRequest, authenticate, sql }: Options,
  { path: endpoint, request: schema, failure, handle }: Route<Input, Output, Failure>,
) {
  const isExpected = Schema.is(failure);
  const encodeFailure = Schema.encodeSync(failure);

  const answer = Effect.fn(function* (
    { headers }: HttpServerRequest.HttpServerRequest,
    developer: Developer,
  ) {
    if (headers["content-type"] !== "application/json") return refuse(415, "Expected JSON.");
    const input = yield* readBody(schema);
    if (Option.isNone(input)) return refuse(400, unreadable);

    const operation = `${endpoint.replace("/api/", "")}.${input.value.action}`;
    return yield* handle(input.value, developer).pipe(
      logUnexpected(operation, isExpected),
      Effect.provideService(SqlClient.SqlClient, sql),
      Effect.match({
        onSuccess: (result) =>
          Response.jsonUnsafe(result, { headers: { "cache-control": "no-store" } }),
        onFailure: (error) =>
          isExpected(error)
            ? Response.jsonUnsafe({ failure: encodeFailure(error) }, { status: 400 })
            : refuse(500, unexpected),
      }),
      Effect.catchDefect(() => Effect.succeed(refuse(500, unexpected))),
    );
  });

  return HttpRouter.add("POST", endpoint, (request) =>
    Effect.gen(function* () {
      if (!acceptRequest(request)) return refuse(403, "Invalid local request.");
      const answered = yield* authenticate(request.headers["authorization"], (developer) =>
        answer(request, developer),
      );
      return answered ?? refuse(401, "Developer credential required.");
    }),
  );
}
