import { asDeveloper, createAccess } from "@friction/access/assembly";
import { openSessionImports } from "@friction/ingestion";
import { hostInvestigations } from "@friction/investigations";
import { sourceInstructions, sourceTools, sourceHandlers } from "@friction/sources/ai";
import { McpServer } from "effect/ai";
import { createServer } from "node:http";
import { NodeHttpServer } from "@effect/platform-node";
import { Context, Effect, Layer } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { serverCredentials } from "../runtime/local/credentials.ts";
import { fromOwnPages, localRequest, sentTo } from "../runtime/local/request.ts";
import { listenOnIPv6 } from "../runtime/local/ipv6.ts";
import { openInstallation } from "../runtime/local/installation.ts";
import { mcpRoutes, type Registrations } from "@friction/mcp";
import { cliRoutes } from "@friction/cli/server";
import { browserAccess, builtPages, pagesFromSource, webData, webRoutes } from "@friction/web";

function accessGuidance(dev: boolean) {
  const cli = dev ? 'node "$friction_cli" --dev' : 'node "$friction_cli"';
  return `No authorized Friction Workspace. Ask the developer to set friction_cli to the absolute path of app/entrypoints/cli.ts in the Friction checkout and run ${cli} workspace current and ${cli} access status <client> in the project directory, with the helper’s --client value as the client. Match the helper’s port, data directory and any --workspace override. Keep helper output private. Reconnect after access changes. Never grant yourself access.`;
}

const sourceRegistrations = McpServer.toolkit(sourceTools).pipe(Layer.provide(sourceHandlers));

const listen = Effect.fn(function* <E, R>(
  routes: Layer.Layer<never, E, R | HttpRouter.HttpRouter>,
  port: number,
) {
  const server = createServer();
  const http = NodeHttpServer.layer(() => server, { host: "127.0.0.1", port });
  const app = HttpRouter.serve(routes, { disableListenLog: true, disableLogger: true });
  return yield* Layer.build(Layer.provideMerge(app, http)).pipe(
    Effect.map((running) => Context.get(running, HttpServer.HttpServer).address),
    Effect.map((address) => new URL("/api", HttpServer.formatAddress(address))),
    Effect.tap((url) => listenOnIPv6(server, Number(url.port || 80))),
    Effect.mapError(
      () => `Cannot start Friction on port ${port}. Check whether the port is in use.`,
    ),
  );
});

function publishAddress(credentials: ReturnType<typeof serverCredentials>, url: URL) {
  return Effect.acquireRelease(
    Effect.try({
      try: () => credentials.publish(Number(url.port || 80)),
      catch: () => "Cannot publish the server address. Check the Friction data directory.",
    }),
    (unpublish) => Effect.sync(unpublish),
  );
}

export const start = Effect.fn("Friction.start")(function* (
  dataRoot: string,
  port: number,
  dev: boolean = false,
  registrations: Registrations = sourceRegistrations,
) {
  const { database, files, secret, stopped } = yield* openInstallation(dataRoot, dev);
  const investigations = hostInvestigations();
  const services = Context.merge(database, investigations.context);
  const credentials = serverCredentials(dataRoot, secret);
  const access = createAccess(credentials);
  const imports = yield* openSessionImports();
  const browsers = browserAccess();
  const data = yield* Effect.provide(webData({ asDeveloper, imports, hidden: files }), services);
  const pages = yield* dev ? pagesFromSource(port) : builtPages();
  const routes = Layer.mergeAll(
    cliRoutes({
      acceptRequest: localRequest,
      authenticate: access.authenticateDeveloper,
      grants: access.grants,
      imports,
      letBrowserIn: () => ({ name: browsers.name, ticket: browsers.issueTicket() }),
      hidden: files,
    }),
    mcpRoutes({
      name: dev ? "friction_dev" : "friction",
      instructions: sourceInstructions,
      denied: accessGuidance(dev),
      acceptRequest: localRequest,
      authorizedRead: access.read,
      registrations,
    }),
    webRoutes({
      sentTo,
      fromOwnPages,
      browsers,
      pages,
      data,
      openCommand: `vp run friction ${dev ? "--dev " : ""}open`,
    }),
  );
  const url = yield* Effect.provide(listen(routes, port), services);
  yield* publishAddress(credentials, url);
  // The server waits for its open requests when it closes, and an analyst can take minutes.
  yield* Effect.addFinalizer(() => investigations.stop);
  return {
    url,
    prepareImports: imports.prepare,
    stopped: Effect.andThen(
      stopped,
      Effect.fail("PostgreSQL stopped unexpectedly. Restart Friction to reconnect."),
    ),
  };
});
