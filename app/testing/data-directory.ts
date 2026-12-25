import {
  existsSync,
  mkdtempDisposableSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PgClient } from "@effect/sql-pg";
import { Effect, type Scope } from "effect";
import { SqlClient } from "effect/sql";
import { start } from "../assembly/server.ts";
import { executeCli } from "../entrypoints/cli.ts";
import { postgres } from "../runtime/local/postgres.ts";

type Options = { dev?: boolean; port?: number };

const run = <A, E>(operation: Effect.Effect<A, E, Scope.Scope>) =>
  Effect.runPromise(Effect.scoped(operation));

export function dataDirectory() {
  const data = mkdtempDisposableSync(join(tmpdir(), "friction-data-"));
  const root = data.path;
  const database = join(root, "postgres");
  const tokenFile = join(root, "developer.token");

  const running = Effect.fn(function* ({ dev = false, port = 0 }: Options) {
    const { url } = yield* start(root, port, dev);
    return (...args: string[]) => executeCli(database, args, root, Number(url.port), dev);
  });

  return {
    root,
    database,
    tokenFile,
    readToken: () => readFileSync(tokenFile, "utf8"),
    writeToken: (token: string) => writeFileSync(tokenFile, token, { mode: 0o600 }),

    startAndStop: (options: Options = {}) => run(Effect.asVoid(running(options))),
    startupError: (options: Options = {}) => run(Effect.flip(running(options))),
    serveError: () => run(Effect.flip(executeCli(database, ["serve"], root, 0))),
    whileRunning: <A, E>(
      options: Options,
      use: (cli: Effect.Success<ReturnType<typeof running>>) => Effect.Effect<A, E, Scope.Scope>,
    ) => run(Effect.flatMap(running(options), use)),
    cli: (options: Options, ...args: string[]) =>
      run(Effect.flatMap(running(options), (cli) => cli(...args))),

    query: <A>(statement: (sql: SqlClient.SqlClient) => Effect.Effect<A, unknown>) =>
      run(
        Effect.flatMap(postgres(database), (config) =>
          Effect.provide(Effect.flatMap(SqlClient.SqlClient, statement), PgClient.layer(config)),
        ),
      ),

    whatIsRunning: () => ({
      postgres: existsSync(join(database, "postmaster.pid")),
      published: readdirSync(root).filter((file) => file.startsWith("runtime")),
    }),
    [Symbol.dispose]: () => data.remove(),
  };
}

export const nothingRunning = { postgres: false, published: [] };
