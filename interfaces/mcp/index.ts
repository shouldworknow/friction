import { accessDenied, WorkspaceRead, type Access } from "@friction/access";
import { ByteSize, Effect, Layer } from "effect";
import { McpProtocol, McpServer } from "effect/ai";
import { SqlClient } from "effect/sql";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  Headers,
  HttpIncomingMessage,
  HttpEffect,
  HttpRouter,
  HttpServerResponse,
  HttpServerRequest,
} from "effect/http";

export type Registrations = Layer.Layer<
  never,
  never,
  McpServer.McpServer | McpServer.McpRequest<"Requires", WorkspaceRead>
>;

interface Options {
  registrations: Registrations;
  name: string;
  denied: string;
  acceptRequest: (request: HttpServerRequest.HttpServerRequest) => boolean;
  authorizedRead: Access["read"];
  sql: SqlClient.SqlClient;
}

// Effect owns session lifetimes and evicts idle sessions at capacity. Bind each
// client-facing ID to its original bearer without keeping a second session cache.
const maxSessions = 10_000;
const sessionHeader = "mcp-session-id";

function sessionGuard(acceptRequest: Options["acceptRequest"]) {
  const key = randomBytes(32);
  function bind(id: string, owner: string) {
    const tag = createHmac("sha256", key)
      .update(JSON.stringify([id, owner]))
      .digest("base64url");
    return id + "." + tag;
  }

  return HttpRouter.middleware((next) =>
    Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest;
      if (!acceptRequest(request)) return HttpServerResponse.empty({ status: 403 });
      const session = request.headers[sessionHeader];
      const owner = request.headers["authorization"] ?? "";
      const handle = next.pipe(
        Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.kilobytes(256)),
      );
      if (session !== undefined) {
        const id = session.slice(0, session.lastIndexOf("."));
        const expected = Buffer.from(bind(id, owner));
        const actual = Buffer.from(session);
        if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
          return HttpServerResponse.empty({ status: 403 });
        const headers = Headers.set(request.headers, sessionHeader, id);
        return yield* Effect.provideService(
          handle,
          HttpServerRequest.HttpServerRequest,
          request.modify({ headers }),
        );
      }
      const response = yield* handle;
      yield* HttpEffect.appendPreResponseHandler((_, final) => {
        const issued = final.headers[sessionHeader];
        return Effect.succeed(
          issued ? HttpServerResponse.setHeader(final, sessionHeader, bind(issued, owner)) : final,
        );
      });
      return response;
    }),
  ).layer;
}

export function mcpRoutes({
  registrations,
  name,
  denied,
  acceptRequest,
  authorizedRead,
  sql,
}: Options) {
  const access = McpServer.middleware<{ provides: WorkspaceRead }>()((effect, { headers }) =>
    Effect.provideService(effect, WorkspaceRead, (action, query) =>
      authorizedRead(headers["authorization"], action, query).pipe(
        Effect.provideService(SqlClient.SqlClient, sql),
        Effect.mapError((error) => {
          if (error === accessDenied) return denied;
          if (typeof error === "string") return error;
          return "Could not check access. Retry the request or check the local Friction server.";
        }),
      ),
    ),
  );
  return McpServer.layerHttp({
    name,
    version: "0.1.0",
    path: "/mcp",
    allowSessionTermination: true,
    maxSessions,
    protocols: [McpProtocol.v2025_11_25, McpProtocol.v2025_06_18, McpProtocol.v2026_07_28],
    registrations: registrations.pipe(Layer.provide(access.layer)),
  }).pipe(Layer.provide(sessionGuard(acceptRequest)));
}
