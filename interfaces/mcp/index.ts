import type { Access } from "@friction/access";
import { AccessDenied } from "@friction/access/core";
import { logUnexpected } from "@friction/diagnostics";
import { Advice, WorkspaceRead } from "@friction/sources/ai";
import { ByteSize, Effect, Layer } from "effect";
import { McpProtocol, McpServer } from "effect/ai";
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
  /** What every client is told on connecting, whether or not it has a grant. */
  instructions: string;
  denied: string;
  acceptRequest: (request: HttpServerRequest.HttpServerRequest) => boolean;
  authorizedRead: Access["read"];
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

export function mcpRoutes(options: Options) {
  const { registrations, name, instructions, denied, acceptRequest, authorizedRead } = options;
  const access = McpServer.middleware<{ provides: WorkspaceRead }>()((effect, { headers }) =>
    Effect.provideService(effect, WorkspaceRead, (query) =>
      authorizedRead(headers["authorization"], query).pipe(
        logUnexpected(
          "mcp.read",
          (error) => error instanceof AccessDenied || error instanceof Advice,
        ),
        Effect.mapError((error) => {
          if (error instanceof Advice) return error;
          if (error instanceof AccessDenied) return new Advice({ message: denied });
          return new Advice({
            message:
              "Could not check access. Retry the request or check the local Friction server.",
          });
        }),
      ),
    ),
  );
  return McpServer.layerHttp({
    name,
    instructions,
    version: "0.1.0",
    path: "/mcp",
    allowSessionTermination: true,
    maxSessions,
    protocols: [McpProtocol.v2025_11_25, McpProtocol.v2025_06_18, McpProtocol.v2026_07_28],
    registrations: registrations.pipe(Layer.provide(access.layer)),
  }).pipe(Layer.provide(sessionGuard(acceptRequest)));
}
