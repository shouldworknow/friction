import { execFile, spawn } from "node:child_process";
import { existsSync, mkdtempDisposableSync, readFileSync, symlinkSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { Effect, Schema } from "effect";

const username = "postgres";
const port = 5432;

export class MissingCluster extends Error {}

type ClusterMode = "existing" | "createIfMissing";

export const openCluster = (directory: string, mode: ClusterMode) =>
  Effect.gen(function* () {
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
        try: () => start(directory, host, mode),
        catch: (cause) =>
          cause instanceof Error ? cause : new Error("Cannot start PostgreSQL", { cause }),
      }),
      ({ stop }) => Effect.promise(stop),
    );
    // Register cleanup before waiting so interruption during startup also stops our child.
    const failure = yield* Effect.promise(() => server.ready).pipe(Effect.timeout("30 seconds"));
    if (failure) return yield* Effect.fail(failure);
    return {
      config: { host, port, username, database: "postgres" },
      initialized: server.initialized,
      stopped: Effect.promise(() => server.closed),
    };
  });

export const postgres = (directory: string) =>
  Effect.map(openCluster(directory, "createIfMissing"), (cluster) => cluster.config);

const decodeLinks = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Array(Schema.Struct({ source: Schema.String, target: Schema.String })),
  ),
);

// PostgreSQL refuses to run as root, as cloud agents often do. In a user namespace it runs
// as an ordinary user without root's capabilities, and its files keep the same owner.
function unprivileged(program: string, args: string[]): [string, string[]] {
  if (process.platform !== "linux" || process.getuid?.() !== 0) return [program, args];
  return ["unshare", ["--user", "--map-user=nobody", "--", program, ...args]];
}

async function start(directory: string, host: string, mode: ClusterMode) {
  const entry = import.meta.resolve(`@embedded-postgres/${process.platform}-${process.arch}`);
  const native = fileURLToPath(new URL("../native/", entry));
  const links = decodeLinks(readFileSync(join(native, "pg-symlinks.json"), "utf8"));
  // Supply Linux library aliases privately without running postinstall or altering node_modules.
  for (const { source, target } of links) {
    symlinkSync(join(native, "lib", basename(source)), join(host, basename(target)));
  }

  const env = { LC_ALL: "C", LD_LIBRARY_PATH: `${host}:${join(native, "lib")}` };
  const initialized = !existsSync(join(directory, "PG_VERSION"));
  if (initialized) {
    if (mode === "existing") throw new MissingCluster();
    const [file, args] = unprivileged(join(native, "bin/initdb"), [
      "-D",
      directory,
      "-U",
      username,
      "--encoding=UTF8",
      "--auth-local=trust",
      "--auth-host=reject",
    ]);
    await promisify(execFile)(file, args, { env });
  }

  // Keep the server outside the terminal's process group so its clients close before it does.
  const [file, args] = unprivileged(join(native, "bin/postgres"), [
    "-D",
    directory,
    "-k",
    host,
    "-p",
    String(port),
    "-c",
    "listen_addresses=",
  ]);
  const child = spawn(file, args, {
    env,
    detached: true,
    stdio: ["ignore", "ignore", "pipe"],
  });
  const closed = new Promise<void>((resolve) => child.once("close", () => resolve()));
  const ready = new Promise<Error | undefined>((resolve) => {
    let log = "";
    child.once("error", resolve);
    child.once("close", () => resolve(new Error(`PostgreSQL failed to start: ${log}`)));
    child.stderr.setEncoding("utf8").on("data", function inspect(chunk: string) {
      log = (log + chunk).slice(-4096);
      if (log.includes("database system is ready to accept connections")) {
        child.stderr.off("data", inspect);
        resolve(undefined);
      }
    });
  });
  const stop = () => {
    child.kill("SIGINT");
    return closed;
  };
  return { ready, closed, stop, initialized };
}
