import { createDeveloperAuthenticator } from "@friction/access/assembly";
import { createServer } from "node:http";
import { join } from "node:path";
import { NodeHttpServer } from "@effect/platform-node";
import { Context, Effect, Layer } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { SqlClient } from "effect/sql";
import { serverCredentials } from "../runtime/local/credentials.ts";
import { localRequest } from "../runtime/local/request.ts";
import { openInstallation } from "../runtime/local/installation.ts";
import { cliRoutes } from "@friction/cli/server";

export const start = Effect.fn("Friction.start")(function* (
  root: string,
  port: number,
  dev: boolean = false,
) {
  const directory = join(root, "postgres");
  const { database, secret, stopped } = yield* openInstallation(directory, dev);
  const credentials = serverCredentials(directory, secret);
  const sql = Context.get(database, SqlClient.SqlClient);
  const api = cliRoutes({
    acceptRequest: localRequest,
    authenticate: createDeveloperAuthenticator(credentials),
    sql,
  });
  const http = NodeHttpServer.layer(() => createServer(), { host: "127.0.0.1", port });
  const app = HttpRouter.serve(api, {
    disableListenLog: true,
    disableLogger: true,
  }).pipe(Layer.provideMerge(http));
  const running = yield* Effect.provide(Layer.build(app), database).pipe(
    Effect.mapError(
      () => "Cannot start Friction on 127.0.0.1:" + port + ". Check whether the port is in use.",
    ),
  );
  const { address } = Context.get(running, HttpServer.HttpServer);
  const url = new URL("/api", HttpServer.formatAddress(address));
  yield* Effect.acquireRelease(
    Effect.try(() => credentials.publish(Number(url.port || 80))),
    (unpublish) => Effect.sync(unpublish),
  );
  return {
    url,
    stopped: Effect.andThen(
      stopped,
      Effect.fail("PostgreSQL stopped unexpectedly. Restart Friction to reconnect."),
    ),
  };
});
