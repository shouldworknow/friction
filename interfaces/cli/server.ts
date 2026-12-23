import type { DeveloperAuthenticator } from "@friction/access";
import { ByteSize, Effect, Option } from "effect";
import {
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse as Response,
  HttpIncomingMessage,
} from "effect/http";
import { SqlClient } from "effect/sql";
import { Operation, path } from "./workspaces/contract.ts";
import { manageWorkspaces } from "./workspaces/server.ts";

interface Options {
  acceptRequest: (request: HttpServerRequest.HttpServerRequest) => boolean;
  authenticate: DeveloperAuthenticator;
  sql: SqlClient.SqlClient;
}

function failure(status: number, error: string) {
  return Response.jsonUnsafe({ error }, { status });
}

export function cliRoutes({ acceptRequest, authenticate, sql }: Options) {
  return HttpRouter.add("POST", path, (request) =>
    Effect.gen(function* () {
      const { headers } = request;
      if (!acceptRequest(request)) return failure(403, "Invalid local request.");
      const response = yield* authenticate(headers["authorization"], (developer) =>
        Effect.gen(function* () {
          if (headers["content-type"] !== "application/json") return failure(415, "Expected JSON.");
          const input = yield* HttpServerRequest.schemaBodyJson(Operation, {
            onExcessProperty: "error",
          }).pipe(
            Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.kilobytes(16)),
            Effect.option,
          );
          if (Option.isNone(input)) return failure(400, "Invalid Workspace operation.");
          return yield* manageWorkspaces(input.value, developer).pipe(
            Effect.provideService(SqlClient.SqlClient, sql),
            Effect.match({
              onFailure: (error) =>
                typeof error === "string"
                  ? failure(400, error)
                  : failure(500, "Could not access the Workspace database."),
              onSuccess: (rows) =>
                Response.jsonUnsafe(rows, { headers: { "cache-control": "no-store" } }),
            }),
          );
        }),
      );
      return response ?? failure(401, "Developer credential required.");
    }),
  );
}
