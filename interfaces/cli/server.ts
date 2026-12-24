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

export const cliRoutes = Effect.fn(function* (options: Options) {
  const imports = yield* importService();
  return Layer.mergeAll(
    developerRoute(options, path, Operation, manageWorkspaces),
    developerRoute(options, sourcesPath, SourcesRequest, manageSources),
    developerRoute(options, importPath, ImportRequest, imports),
    developerRoute(options, accessPath, AccessRequest, manageAccess),
  );
});

function failure(status: number, error: typeof SourceFailure.Type) {
  return Response.jsonUnsafe({ error }, { status });
}

function developerRoute<A>(
  { acceptRequest, authenticate, sql }: Options,
  endpoint: `/${string}`,
  schema: Schema.ConstraintDecoder<A>,
  handle: (input: A, developer: Developer) => Effect.Effect<unknown, unknown, SqlClient.SqlClient>,
) {
  const knownFailure =
    endpoint === sourcesPath ? Schema.is(SourceFailure) : Schema.is(WorkspaceFailure);
  return HttpRouter.add("POST", endpoint, (request) =>
    Effect.gen(function* () {
      const { headers } = request;
      if (!acceptRequest(request)) return failure(403, "Invalid local request.");
      const response = yield* authenticate(headers["authorization"], (developer) =>
        Effect.gen(function* () {
          if (headers["content-type"] !== "application/json") return failure(415, "Expected JSON.");
          const input = yield* HttpServerRequest.schemaBodyJson(schema, {
            onExcessProperty: "error",
          }).pipe(
            Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.kilobytes(16)),
            Effect.option,
          );
          if (Option.isNone(input)) return failure(400, "Invalid Workspace operation.");
          return yield* handle(input.value, developer).pipe(
            Effect.provideService(SqlClient.SqlClient, sql),
            Effect.match({
              onFailure: (error) =>
                knownFailure(error)
                  ? failure(400, error)
                  : failure(500, "Could not access the Workspace database."),
              onSuccess: (result) =>
                Response.jsonUnsafe(result, { headers: { "cache-control": "no-store" } }),
            }),
          );
        }),
      );
      return response ?? failure(401, "Developer credential required.");
    }),
  );
}
