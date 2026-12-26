import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { IncomingMessage, ServerResponse } from "node:http";
import { extname, join } from "node:path";
import { NodeHttpServerRequest } from "@effect/platform-node";
import { Effect, Predicate } from "effect";
import { HttpServerRequest, HttpServerResponse as Response } from "effect/http";
import type { ViteDevServer } from "vite-plus";
import { buildPages } from "./build.ts";
import type { WebData } from "./contract.ts";
import { nonceHeader } from "./nonce.ts";
import { guarded } from "./plain-page.ts";

type Request = HttpServerRequest.HttpServerRequest;
interface Handler {
  fetch: (
    request: globalThis.Request,
    options: { context: { data: WebData } },
  ) => Promise<globalThis.Response>;
}

const isHandler = (value: unknown): value is Handler =>
  Predicate.hasProperty(value, "fetch") && typeof value.fetch === "function";

function handlerIn(module: unknown) {
  if (Predicate.hasProperty(module, "default") && isHandler(module.default)) return module.default;
  throw new Error("The pages have no request handler.");
}

/** Answers a request for a page, or for something a page loads. */
export type Pages = (request: Request, data: WebData) => Effect.Effect<Response.HttpServerResponse>;

const client = join(import.meta.dirname, "dist/client/assets");
const types: Record<string, string> = {
  ".css": "text/css",
  ".js": "text/javascript",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

/** Keeps what the pages load in memory, so that a new build can't replace it under a running server. */
const readAssets = () =>
  new Map(readdirSync(client).map((name) => [`/assets/${name}`, readFileSync(join(client, name))]));

/** Serves the pages as built, and builds them first if their source changed. */
export const builtPages = Effect.fn(function* () {
  yield* Effect.try({ try: buildPages, catch: String });
  const load = yield* Effect.cached(
    Effect.promise(async () => {
      const entry = join(import.meta.dirname, "dist/server/server.js");
      return { assets: readAssets(), handler: handlerIn(await import(entry)) };
    }),
  );
  const pages: Pages = (request, data) => {
    const path = request.url.split("?")[0] ?? "";
    return Effect.flatMap(load, ({ assets, handler }) =>
      path.startsWith("/assets/")
        ? Effect.succeed(builtAsset(assets, path))
        : render(handler, request, data),
    );
  };
  return pages;
});

// A file's name holds a hash of its content, so a browser can keep it.
const builtAsset = (assets: ReadonlyMap<string, Uint8Array>, path: string) => {
  const file = assets.get(path);
  if (!file) return Response.empty({ status: 404 });
  return Response.uint8Array(file, {
    contentType: types[extname(path)] ?? "application/octet-stream",
    headers: {
      "cache-control": "private, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
};

const updatesPort = (port: number) => (port > 45_535 ? port - 20_000 : port + 20_000);

/** Serves the pages from their source, and updates them in the browser as it changes. */
export const pagesFromSource = Effect.fn(function* (port: number) {
  // Each checkout has its own port, so give each its own for updates too.
  const ws = port > 0 && { host: "127.0.0.1", port: updatesPort(port) };
  async function createVite() {
    const { createServer } = await import("vite-plus");
    return createServer({
      root: import.meta.dirname,
      configFile: join(import.meta.dirname, "vite.config.ts"),
      appType: "custom",
      server: { middlewareMode: true, ws, hmr: port > 0 },
    });
  }
  // A request can be interrupted while the server starts, and the next one needs the same server.
  let starting: Promise<ViteDevServer> | undefined;
  yield* Effect.addFinalizer(() => Effect.promise(async () => (await starting)?.close()));

  const pages: Pages = Effect.fn(function* (request, data) {
    const vite = yield* Effect.promise(() => (starting ??= createVite()));
    if (yield* servedByVite(vite, request)) return Response.empty();
    const entry = join(import.meta.dirname, "src/server.ts");
    const handler = yield* Effect.promise(async () => handlerIn(await vite.ssrLoadModule(entry)));
    return yield* render(handler, request, data, true);
  });
  return pages;
});

const servedByVite = (vite: ViteDevServer, request: Request) =>
  Effect.callback<boolean>((resume) => {
    const message = NodeHttpServerRequest.toIncomingMessage(request);
    const response = NodeHttpServerRequest.toServerResponse(request);
    // Their types allow HTTP/2, which Friction's server doesn't speak.
    if (message instanceof IncomingMessage && response instanceof ServerResponse) {
      response.once("finish", () => resume(Effect.succeed(true)));
      vite.middlewares(message, response, () => resume(Effect.succeed(false)));
    }
  });

const render = Effect.fn(function* (
  handler: Handler,
  request: Request,
  data: WebData,
  fromSource = false,
) {
  const nonce = randomBytes(16).toString("base64");
  const received = yield* Effect.orDie(HttpServerRequest.toWeb(request));
  if (!fromSource) received.headers.set(nonceHeader, nonce);
  const response = yield* Effect.promise(() => handler.fetch(received, { context: { data } }));
  return Response.setHeaders(
    Response.fromWeb(response),
    guarded(fromSource ? sourcePolicy : builtPolicy(nonce)),
  );
});

// Base UI places popups with inline styles.
const shared = "style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:";
const builtPolicy = (nonce: string) =>
  `default-src 'none'; script-src 'self' 'nonce-${nonce}'; ${shared}; connect-src 'self'; form-action 'self'`;
// Vite adds scripts of its own, and sends updates over a socket.
const sourcePolicy = `default-src 'none'; script-src 'self' 'unsafe-inline'; ${shared}; connect-src 'self' ws:; form-action 'self'`;
