import { createAccess } from "@friction/access/assembly";
import { sourceTools, sourceHandlers } from "@friction/sources/ai";
import { McpServer } from "effect/ai";
import { createServer } from "node:http";
import { join } from "node:path";
import { NodeHttpServer } from "@effect/platform-node";
import { Context, Effect, Layer } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { SqlClient } from "effect/sql";
import { serverCredentials } from "../runtime/local/credentials.ts";
import { localRequest } from "../runtime/local/request.ts";
import { openInstallation } from "../runtime/local/installation.ts";
import { mcpRoutes, type Registrations } from "@friction/mcp";
import { cliRoutes } from "@friction/cli/server";

function accessGuidance(dev: boolean) {
  const cli = dev ? 'node "$friction_cli" --dev' : 'node "$friction_cli"';
  return `No authorized Friction Workspace. Ask the developer to set friction_cli to the absolute path of app/entrypoints/cli.ts in the Friction checkout and run ${cli} workspace current and ${cli} access status codex in the project directory. Replace codex with the helper’s --client value if configured. Match the helper’s port, data directory and any --workspace override. Keep helper output private. Reconnect after access changes. Never grant yourself access.`;
}

const sourceRegistrations = McpServer.toolkit(sourceTools).pipe(Layer.provide(sourceHandlers));

const listen = Effect.fn(function* <E, R>(
  routes: Layer.Layer<never, E, R | HttpRouter.HttpRouter>,
  port: number,
) {
  const http = NodeHttpServer.layer(() => createServer(), { host: "127.0.0.1", port });
  const app = HttpRouter.serve(routes, { disableListenLog: true, disableLogger: true });
  const running = yield* Layer.build(Layer.provideMerge(app, http)).pipe(
    Effect.mapError(
      () => `Cannot start Friction on 127.0.0.1:${port}. Check whether the port is in use.`,
    ),
  );
  const { address } = Context.get(running, HttpServer.HttpServer);
  return new URL("/api", HttpServer.formatAddress(address));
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
  root: string,
  port: number,
  dev: boolean = false,
  registrations: Registrations = sourceRegistrations,
) {
  const directory = join(root, "postgres");
  const { database, secret, stopped } = yield* openInstallation(directory, dev);
  const credentials = serverCredentials(directory, secret);
  const sql = Context.get(database, SqlClient.SqlClient);
  const access = createAccess(credentials);
  const routes = Layer.merge(
    yield* cliRoutes({
      acceptRequest: localRequest,
      authenticate: access.authenticateDeveloper,
      sql,
    }),
    mcpRoutes({
      name: dev ? "friction_dev" : "friction",
      denied: accessGuidance(dev),
      acceptRequest: localRequest,
      authorizedRead: access.read,
      sql,
      registrations,
    }),
  );
  const url = yield* Effect.provide(listen(routes, port), database);
  yield* publishAddress(credentials, url);
  return {
    url,
    stopped: Effect.andThen(
      stopped,
      Effect.fail("PostgreSQL stopped unexpectedly. Restart Friction to reconnect."),
    ),
  };
});
