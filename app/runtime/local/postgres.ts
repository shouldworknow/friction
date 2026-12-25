import { execFile, spawn, type ChildProcessByStdio } from "node:child_process";
import { existsSync, mkdtempDisposableSync, readFileSync, symlinkSync } from "node:fs";
import { basename, join } from "node:path";
import type { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { applicationRole } from "@friction/database/isolation";
import { Effect, Schema } from "effect";

const username = "postgres";
const port = 5432;

export function hasCluster(directory: string) {
  return existsSync(join(directory, "PG_VERSION"));
}

export const openCluster = Effect.fn(function* (directory: string) {
  // A private, short path keeps Unix sockets within macOS's path limit.
  const { path: host } = yield* Effect.acquireRelease(
    Effect.try({
      try: () => mkdtempDisposableSync("/tmp/friction-pg-"),
      catch: (cause) => new Error("Cannot create the PostgreSQL socket directory", { cause }),
    }),
    (temporary) => Effect.sync(() => temporary.remove()),
  );
  const server = yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: () => start(directory, host),
      catch: (cause) =>
        cause instanceof Error ? cause : new Error("Cannot start PostgreSQL", { cause }),
    }),
    ({ stop }) => Effect.promise(stop),
  );
  // Register cleanup before waiting so interruption during startup also stops our child.
  const failure = yield* Effect.promise(() => server.startupFailure).pipe(
    Effect.timeout("30 seconds"),
  );
  if (failure) return yield* Effect.fail(failure);
  return {
    config: { host, port, username, database: "postgres" },
    initialized: server.initialized,
    stopped: Effect.promise(() => server.closed),
  };
});

export const postgres = (directory: string) =>
  Effect.map(openCluster(directory), (cluster) => cluster.config);

type Config = Effect.Success<ReturnType<typeof postgres>>;

// The cluster's own user owns the tables, so row-level security doesn't restrict it.
export function asApplication(config: Config) {
  return { ...config, username: applicationRole.name };
}

async function start(directory: string, host: string) {
  const programs = embeddedPrograms(host);
  const initialized = !hasCluster(directory);
  if (initialized) await createCluster(programs, directory);
  return { initialized, ...startServer(programs, directory, host) };
}

type Programs = ReturnType<typeof embeddedPrograms>;

function embeddedPrograms(libraryAliases: string) {
  const entry = import.meta.resolve(`@embedded-postgres/${process.platform}-${process.arch}`);
  const native = fileURLToPath(new URL("../native/", entry));
  linkLibraries(native, libraryAliases);
  return {
    initdb: join(native, "bin/initdb"),
    postgres: join(native, "bin/postgres"),
    env: { LC_ALL: "C", LD_LIBRARY_PATH: `${libraryAliases}:${join(native, "lib")}` },
  };
}

const decodeLinks = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Array(Schema.Struct({ source: Schema.String, target: Schema.String })),
  ),
);

// Supply Linux library aliases privately without running postinstall or altering node_modules.
function linkLibraries(native: string, directory: string) {
  const links = decodeLinks(readFileSync(join(native, "pg-symlinks.json"), "utf8"));
  for (const { source, target } of links)
    symlinkSync(join(native, "lib", basename(source)), join(directory, basename(target)));
}

// PostgreSQL refuses to run as root, as cloud agents often do. In a user namespace it runs
// as an ordinary user without root's capabilities, and its files keep the same owner.
function unprivileged(program: string, args: string[]): [string, string[]] {
  if (process.platform !== "linux" || process.getuid?.() !== 0) return [program, args];
  return ["unshare", ["--user", "--map-user=nobody", "--", program, ...args]];
}

async function createCluster({ initdb, env }: Programs, directory: string) {
  const [file, args] = unprivileged(initdb, [
    `--pgdata=${directory}`,
    `--username=${username}`,
    "--encoding=UTF8",
    "--auth-local=trust",
    "--auth-host=reject",
  ]);
  await promisify(execFile)(file, args, { env });
}

function startServer({ postgres: program, env }: Programs, directory: string, host: string) {
  const [file, args] = unprivileged(program, [
    "-D",
    directory,
    `--unix_socket_directories=${host}`,
    `--port=${port}`,
    "--listen_addresses=",
  ]);
  const child = spawn(file, args, {
    env,
    // Keep the server outside the terminal's process group so its clients close before it does.
    detached: true,
    stdio: ["ignore", "ignore", "pipe"],
  });
  const closed = new Promise<void>((resolve) => child.once("close", () => resolve()));
  const stop = () => {
    child.kill("SIGINT");
    return closed;
  };
  return { startupFailure: watchStartup(child), closed, stop };
}

function watchStartup(server: ChildProcessByStdio<null, null, Readable>) {
  return new Promise<Error | undefined>((resolve) => {
    let log = "";
    server.once("error", resolve);
    server.once("close", () => resolve(new Error(`PostgreSQL failed to start: ${log}`)));
    server.stderr.setEncoding("utf8").on("data", function inspect(chunk: string) {
      log = (log + chunk).slice(-4096);
      if (log.includes("database system is ready to accept connections")) {
        server.stderr.off("data", inspect);
        resolve(undefined);
      }
    });
  });
}
