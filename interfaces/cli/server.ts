import { SourcesRequest, sourcesPath, SourceFailure } from "./sources/contract.ts";
import { manageSources } from "./sources/server.ts";
import { ImportRequest, importPath } from "./import/contract.ts";
import { importService } from "./import/server.ts";
import type { Access, Developer } from "@friction/access";
import { ByteSize, Effect, Layer, Option, Schema } from "effect";
import {
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse as Response,
  HttpIncomingMessage,
} from "effect/http";
import { SqlClient } from "effect/sql";
import { Operation, path, WorkspaceFailure } from "./workspaces/contract.ts";
import { manageWorkspaces } from "./workspaces/server.ts";
import { accessPath, AccessRequest } from "./access/contract.ts";
import { manageAccess } from "./access/server.ts";

interface Options {
  acceptRequest: (request: HttpServerRequest.HttpServerRequest) => boolean;
  authenticate: Access["authenticateDeveloper"];
  sql: SqlClient.SqlClient;
}

interface Route<Input> {
  path: `/${string}`;
  request: Schema.ConstraintDecoder<Input>;
  failure: Schema.ConstraintDecoder<unknown>;
  handle: (
    input: Input,
    developer: Developer,
  ) => Effect.Effect<unknown, unknown, SqlClient.SqlClient>;
}

export const cliRoutes = Effect.fn(function* (options: Options) {
  const imports = yield* importService();
  return Layer.mergeAll(
    developerRoute(options, {
      path,
      request: Operation,
      failure: WorkspaceFailure,
      handle: manageWorkspaces,
    }),
    developerRoute(options, {
      path: sourcesPath,
      request: SourcesRequest,
      failure: SourceFailure,
      handle: manageSources,
    }),
    developerRoute(options, {
      path: importPath,
      request: ImportRequest,
      failure: WorkspaceFailure,
      handle: imports,
    }),
    developerRoute(options, {
      path: accessPath,
      request: AccessRequest,
      failure: WorkspaceFailure,
      handle: manageAccess,
    }),
  );
});

function refuse(status: number, error: unknown) {
  return Response.jsonUnsafe({ error }, { status });
}

const unreadable =
  "Could not read the request. Friction and the CLI may be different versions. Restart the server and retry.";

function readBody<Input>(schema: Schema.ConstraintDecoder<Input>) {
  return HttpServerRequest.schemaBodyJson(schema, { onExcessProperty: "error" }).pipe(
    Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.kilobytes(16)),
    Effect.option,
  );
}

function developerRoute<Input>(
  { acceptRequest, authenticate, sql }: Options,
  { path: endpoint, request: schema, failure, handle }: Route<Input>,
) {
  const isExpected = Schema.is(failure);

  const answer = Effect.fn(function* (
    { headers }: HttpServerRequest.HttpServerRequest,
    developer: Developer,
  ) {
    if (headers["content-type"] !== "application/json") return refuse(415, "Expected JSON.");
    const input = yield* readBody(schema);
    if (Option.isNone(input)) return refuse(400, unreadable);

    return yield* handle(input.value, developer).pipe(
      Effect.provideService(SqlClient.SqlClient, sql),
      Effect.match({
        onSuccess: (result) =>
          Response.jsonUnsafe(result, { headers: { "cache-control": "no-store" } }),
        onFailure: (error) =>
          isExpected(error)
            ? refuse(400, error)
            : refuse(500, "Could not access the Workspace database."),
      }),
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
