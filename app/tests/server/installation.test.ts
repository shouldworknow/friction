import { chmodSync, existsSync, mkdirSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { expect, test, vi } from "vite-plus/test";
import { openInstallation } from "../../runtime/local/installation.ts";
import { dataDirectory, nothingRunning } from "../../testing/data-directory.ts";

const validToken = `installed:${"b".repeat(64)}`;

async function unidentifiedDatabase() {
  const data = dataDirectory();
  mkdirSync(data.database, { mode: 0o700 });
  await data.query((sql) => sql`create table legacy as select 42 as value`);
  return data;
}

test.each([
  { environment: "installed", dev: false, variable: "FRICTION_DATA_DIR" },
  { environment: "development", dev: true, variable: "FRICTION_DEV_DATA_DIR" },
])(
  "$environment Friction refuses an unidentified database and creates no credential",
  async ({ dev, variable }) => {
    using data = await unidentifiedDatabase();

    expect(await data.startupError({ dev })).toContain(`set ${variable} to a new directory`);

    expect(existsSync(data.tokenFile)).toBe(false);
  },
  20_000,
);

test("row-level security restricts the running application", async () => {
  using data = dataDirectory();
  const restricted = Effect.gen(function* () {
    const { database } = yield* openInstallation(data.database, false);
    return yield* Effect.provide(
      Effect.flatMap(
        SqlClient.SqlClient,
        (sql) => sql`select row_security_active('workspace_sources') as active`,
      ),
      database,
    );
  });

  expect(await Effect.runPromise(Effect.scoped(restricted))).toEqual([{ active: true }]);
}, 20_000);

test("a valid credential does not vouch for an unidentified database", async () => {
  using data = await unidentifiedDatabase();
  data.writeToken(validToken);

  expect(await data.startupError()).toContain("Cannot verify this database’s environment");

  expect(data.readToken()).toBe(validToken);
}, 20_000);

test("refusing an unidentified database leaves its contents alone", async () => {
  using data = await unidentifiedDatabase();
  await data.startupError();
  data.writeToken(validToken);
  await data.startupError();

  const rows = await data.query(
    (sql) => sql`select value, to_regclass('friction_local.environment') as identity,
      to_regclass('public.workspace_migrations') as migrations from legacy`,
  );

  expect(rows).toEqual([{ value: 42, identity: null, migrations: null }]);
}, 20_000);

test.each([
  {
    problem: "conflicting",
    change: (token: string) => token.replace("installed", "development"),
    mode: 0o600,
    message: "different environment",
  },
  {
    problem: "exposed",
    change: (token: string) => token,
    mode: 0o644,
    message: "private data directory",
  },
  {
    problem: "malformed",
    change: (token: string) => `${token}:extra`,
    mode: 0o600,
    message: "malformed",
  },
])(
  "an installation refuses $problem credentials without replacing them",
  async ({ change, mode, message }) => {
    using data = dataDirectory();
    await data.startAndStop();
    const token = change(data.readToken());
    data.writeToken(token);
    chmodSync(data.tokenFile, mode);

    expect(await data.startupError()).toContain(message);

    expect(data.readToken()).toBe(token);
    expect(statSync(data.tokenFile).mode & 0o777).toBe(mode);
  },
  20_000,
);

test("a database that lost its identity gets no new credential", async () => {
  using data = dataDirectory();
  await data.startAndStop();
  rmSync(data.tokenFile);
  await data.query((sql) => sql`delete from friction_local.environment`);

  expect(await data.startupError()).toContain("FRICTION_DATA_DIR");

  expect(existsSync(data.tokenFile)).toBe(false);
}, 20_000);

test("a running server does not replace a lost credential", async () => {
  using data = dataDirectory();

  const error = await data.whileRunning({ dev: true }, (cli) => {
    rmSync(data.tokenFile);
    return Effect.flip(cli("workspace", "list"));
  });

  expect(error).toContain("dev.ts'");
  expect(existsSync(data.tokenFile)).toBe(false);
}, 20_000);

test("restarting after losing the credential restores access to the Workspaces", async () => {
  using data = dataDirectory();
  using notice = vi.spyOn(console, "warn").mockImplementation(() => {});
  const workspace = await data.cli({ dev: true }, "init");
  rmSync(data.tokenFile);

  expect(await data.cli({ dev: true }, "workspace", "current")).toBe(workspace);
  expect(notice).toHaveBeenCalledOnce();
}, 20_000);

test("only a start that replaces a lost credential reports it", async () => {
  using data = dataDirectory();
  using notice = vi.spyOn(console, "warn").mockImplementation(() => {});

  await data.startAndStop();
  expect(notice).not.toHaveBeenCalled();

  rmSync(data.tokenFile);
  await data.startAndStop();
  expect(notice).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/Recovered.*developer/i));
}, 20_000);

test("tables from the retired prototype are ignored and kept", async () => {
  using data = dataDirectory();
  await data.startAndStop({ dev: true });
  await data.query((sql) => sql`create table experiences as select 'old session' as experience`);

  expect(await data.cli({ dev: true }, "workspace", "list")).toContain("No Workspaces");

  expect(await data.query((sql) => sql`select experience from experiences`)).toEqual([
    { experience: "old session" },
  ]);
}, 20_000);

test("serve explains a divergent migration history and stops PostgreSQL", async () => {
  using data = dataDirectory();
  await data.startAndStop();
  await data.query(
    (sql) => sql`update workspace_migrations set name = 'different' where migration_id = 1`,
  );

  expect(await data.serveError()).toMatch(
    /Database history differs at migration 1.*matching version/s,
  );

  expect(data.whatIsRunning()).toEqual(nothingRunning);
}, 20_000);

test("a credential without its database prevents creating a new one", async () => {
  using data = dataDirectory();
  data.writeToken(validToken);

  expect(await data.startupError()).toContain("Restore the original postgres/ directory");

  expect(existsSync(data.database)).toBe(false);
  expect(data.readToken()).toBe(validToken);
});

test("a credential with an empty database directory prevents creating a new database", async () => {
  using data = dataDirectory();
  data.writeToken(validToken);
  mkdirSync(data.database, { mode: 0o700 });

  expect(await data.startupError()).toContain("Restore the original postgres/ directory");

  expect(existsSync(join(data.database, "PG_VERSION"))).toBe(false);
  expect(data.readToken()).toBe(validToken);
});

test("restoring a missing database brings its Workspaces back", async () => {
  using data = dataDirectory();
  const workspace = await data.cli({}, "init");
  const moved = join(data.root, "moved");
  renameSync(data.database, moved);
  await data.startupError();

  renameSync(moved, data.database);

  expect(await data.cli({}, "workspace", "current")).toBe(workspace);
}, 20_000);

test("starting Friction twice repeats PostgreSQL's own explanation", async () => {
  using data = dataDirectory();

  const error = await data.whileRunning({}, () => Effect.promise(() => data.startupError()));

  expect(error).toMatch(/whether Friction is already running.*lock file .* already exists/s);
}, 20_000);
