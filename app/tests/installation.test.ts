import {
  mkdirSync,
  mkdtempDisposableSync,
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
  statSync,
  chmodSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { expect, test, vi } from "vite-plus/test";
import { start } from "../assembly/server.ts";
import { executeCli } from "../entrypoints/cli.ts";
import { postgres } from "../runtime/local/postgres.ts";

function inDatabase<A, E>(directory: string, operation: Effect.Effect<A, E, SqlClient.SqlClient>) {
  return Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const config = yield* postgres(directory);
        return yield* Effect.provide(operation, PgClient.layer(config));
      }),
    ),
  );
}

test("unidentified databases stay untouched even with a valid developer credential", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-legacy-"));
  const directory = join(data.path, "postgres");
  const file = join(data.path, "developer.token");
  mkdirSync(directory, { mode: 0o700 });
  await inDatabase(
    directory,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* sql`create table legacy as select 42 as value`;
    }),
  );
  const failure = () => Effect.runPromise(Effect.flip(Effect.scoped(start(data.path, 0))));
  expect(await failure()).toContain("FRICTION_DATA_DIR");
  expect(existsSync(file)).toBe(false);
  const dev = Effect.scoped(start(data.path, 0, true));
  expect(await Effect.runPromise(Effect.flip(dev))).toContain("FRICTION_DEV_DATA_DIR");
  expect(existsSync(file)).toBe(false);
  const credential = `installed:${"b".repeat(64)}`;
  writeFileSync(file, credential, { mode: 0o600 });
  expect(await failure()).toContain("FRICTION_DATA_DIR");
  expect(readFileSync(file, "utf8")).toBe(credential);
  const rows = await inDatabase(
    directory,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      return yield* sql`select value, to_regclass('friction_local.environment') as identity,
      to_regclass('public.workspace_migrations') as migrations from legacy`;
    }),
  );
  expect(rows).toEqual([{ value: 42, identity: null, migrations: null }]);
}, 20_000);

test("an identified database never replaces an invalid, conflicting or exposed credential", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-invalid-"));
  await Effect.runPromise(Effect.scoped(start(data.path, 0)));
  const file = join(data.path, "developer.token");
  const valid = readFileSync(file, "utf8");
  for (const [text, mode, message] of [
    [valid.replace("installed", "development"), 0o600, "different environment"],
    [valid, 0o644, "private data directory"],
    [`${valid}:extra`, 0o600, "malformed"],
  ] as const) {
    writeFileSync(file, text);
    chmodSync(file, mode);
    const error = await Effect.runPromise(Effect.flip(Effect.scoped(start(data.path, 0))));
    expect(error).toContain(message);
    expect(readFileSync(file, "utf8")).toBe(text);
    expect(statSync(file).mode & 0o777).toBe(mode);
  }
}, 20_000);

test("a missing identity row prevents recovery even on a previously verified database", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-empty-"));
  await Effect.runPromise(Effect.scoped(start(data.path, 0)));
  const file = join(data.path, "developer.token");
  renameSync(file, join(data.path, "original"));
  await inDatabase(
    join(data.path, "postgres"),
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* sql`delete from friction_local.environment`;
    }),
  );
  const failure = await Effect.runPromise(Effect.flip(Effect.scoped(start(data.path, 0))));
  expect(failure).toContain("FRICTION_DATA_DIR");
  expect(existsSync(file)).toBe(false);
}, 20_000);

test("only a restart recovers the development credential while the server is running", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-dev-recovery-"));
  using notice = vi.spyOn(console, "warn").mockImplementation(() => {});
  const file = join(data.path, "developer.token");
  const directory = join(data.path, "postgres");
  const run = Effect.gen(function* () {
    const { url } = yield* start(data.path, 0, true);
    const workspace = (action: string, ...args: string[]) =>
      executeCli(directory, ["workspace", action, ...args], data.path, Number(url.port), true);
    yield* workspace("create", "Harbor");
    yield* workspace("link", "Harbor");
    renameSync(file, join(data.path, "original"));
    expect(yield* Effect.flip(workspace("current"))).toContain("dev.ts'");
    expect(existsSync(file)).toBe(false);
  });
  await Effect.runPromise(Effect.scoped(run));
  expect(notice).not.toHaveBeenCalled();
  const current = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { url } = yield* start(data.path, 0, true);
        return yield* executeCli(
          directory,
          ["workspace", "current"],
          data.path,
          Number(url.port),
          true,
        );
      }),
    ),
  );
  expect(current).toContain("Harbor");
  expect(notice).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/Recovered.*developer/i));
}, 20_000);

test("development ignores existing prototype tables and leaves their contents intact", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-retired-"));
  const directory = join(data.path, "postgres");
  await Effect.runPromise(Effect.scoped(start(data.path, 0, true)));
  await inDatabase(
    directory,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* sql`create table experiences as select 'old session' as experience`;
      yield* sql`create table investigations as select 'old question' as question`;
    }),
  );
  const list = Effect.gen(function* () {
    const { url } = yield* start(data.path, 0, true);
    return yield* executeCli(directory, ["workspace", "list"], data.path, Number(url.port), true);
  });
  expect(await Effect.runPromise(Effect.scoped(list))).toContain("No Workspaces");
  const rows = await inDatabase(
    directory,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      return yield* sql`select experience, question from experiences cross join investigations`;
    }),
  );
  expect(rows).toEqual([{ experience: "old session", question: "old question" }]);
}, 20_000);

test("serve explains a divergent migration history and leaves the server offline", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-history-"));
  const directory = join(data.path, "postgres");
  await Effect.runPromise(Effect.scoped(start(data.path, 0)));
  await inDatabase(
    directory,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* sql`UPDATE workspace_migrations SET name = 'different' WHERE migration_id = 1`;
    }),
  );
  const error = await Effect.runPromise(
    Effect.flip(executeCli(directory, ["serve"], data.path, 0)),
  );
  expect(error).toContain("Database history differs at migration 1");
  expect(error).toContain("matching version");
  expect(readdirSync(data.path).filter((file) => file.startsWith("runtime"))).toEqual([]);
  expect(existsSync(join(directory, "postmaster.pid"))).toBe(false);
}, 20_000);

test("an existing credential prevents replacing a missing or empty database", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-restore-"));
  const directory = join(data.path, "postgres");
  const original = join(data.path, "original");
  const run = (...args: string[]) =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const { url } = yield* start(data.path, 0);
          return yield* executeCli(directory, args, data.path, Number(url.port));
        }),
      ),
    );
  const selected = await run("init");
  const token = readFileSync(join(data.path, "developer.token"));
  renameSync(directory, original);
  const attempt = () => Effect.runPromise(Effect.flip(Effect.scoped(start(data.path, 0))));
  expect(await attempt()).toContain("Restore");
  expect(existsSync(directory)).toBe(false);
  mkdirSync(directory, { mode: 0o700 });
  expect(await attempt()).toContain("Restore");
  expect(existsSync(join(directory, "PG_VERSION"))).toBe(false);
  expect(readFileSync(join(data.path, "developer.token"))).toEqual(token);
  renameSync(original, directory);
  expect(await run("workspace", "current")).toBe(selected);
}, 20_000);
