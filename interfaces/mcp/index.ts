import { WorkspaceRead, type Access } from "@friction/access";
import { AccessDenied } from "@friction/access/core";
import { logUnexpected } from "@friction/diagnostics";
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

const maxSessions = 10_000;
const sessionHeader = "mcp-session-id";

// Effect owns session lifetimes and evicts idle sessions at capacity. Bind each
// client-facing ID to its original bearer without keeping a second session cache.
function sessionBinding() {
  const key = randomBytes(32);

  function bind(id: string, owner: string) {
    const tag = createHmac("sha256", key)
      .update(JSON.stringify([id, owner]))
      .digest("base64url");
    return `${id}.${tag}`;
  }

  function unbind(session: string, owner: string) {
    const id = session.slice(0, session.lastIndexOf("."));
    const expected = Buffer.from(bind(id, owner));
    const actual = Buffer.from(session);
    const matches = actual.length === expected.length && timingSafeEqual(actual, expected);
    return matches ? id : undefined;
  }

  return { bind, unbind };
}

function sessionGuard(acceptRequest: Options["acceptRequest"]) {
  const { bind, unbind } = sessionBinding();
  const refused = HttpServerResponse.empty({ status: 403 });

  const bindNewSession = (owner: string) =>
    HttpEffect.appendPreResponseHandler((_, response) => {
      const id = response.headers[sessionHeader];
      return Effect.succeed(
        id ? HttpServerResponse.setHeader(response, sessionHeader, bind(id, owner)) : response,
      );
    });

  return HttpRouter.middleware((next) =>
    Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest;
      if (!acceptRequest(request)) return refused;
      const handle = next.pipe(
        Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.kilobytes(256)),
      );
      const owner = request.headers["authorization"] ?? "";
      const session = request.headers[sessionHeader];
      if (session === undefined) return yield* Effect.tap(handle, () => bindNewSession(owner));

      const id = unbind(session, owner);
      if (id === undefined) return refused;
      const headers = Headers.set(request.headers, sessionHeader, id);
      return yield* Effect.provideService(
        handle,
        HttpServerRequest.HttpServerRequest,
        request.modify({ headers }),
      );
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
        logUnexpected(
          action,
          (error) => error instanceof AccessDenied || typeof error === "string",
        ),
        Effect.mapError((error) => {
          if (error instanceof AccessDenied) return denied;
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
