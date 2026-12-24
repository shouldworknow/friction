import { execFileSync } from "node:child_process";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getTableName } from "drizzle-orm";
import * as schema from "../database/schema.ts";
import { tableOwners } from "../database/types.ts";
import { PgClient } from "@effect/sql-pg";
import { migrate } from "@friction/database/migrations";
import { findAccess, grantAccess } from "@friction/access/testing";
import { initializeWorkspace, resolveWorkspace } from "../testing/workspaces.ts";
import { listSources } from "@friction/sources/testing";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { expect, test } from "vite-plus/test";
import { history, migrateDatabase } from "../database/migrate.ts";
import { postgres } from "../runtime/local/postgres.ts";
import { run } from "../testing/database.ts";

test("every application table has exactly one owner for type generation", () => {
  const tables = Object.values(schema).map((table) => getTableName(table));
  const owned = Object.values(tableOwners)
    .flat()
    .map((table) => getTableName(table));
  expect(owned.toSorted()).toEqual([...new Set(tables)].toSorted());
});

test("adding Sources preserves Workspace links and grants across upgrades and restarts", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-upgrade-"));
  const before = await run(
    data.path,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      expect(
        yield* sql`select migration_id from workspace_migrations order by migration_id`,
      ).toEqual([{ migration_id: 1 }, { migration_id: 2 }]);
      expect(yield* sql`select to_regclass('public.workspace_sources') as sources`).toEqual([
        { sources: null },
      ]);
      const workspace = yield* initializeWorkspace("project", "harbor");
      const { grant } = yield* grantAccess(workspace.id, "codex", "token-hash");
      return { workspace, grant };
    }),
    migrate(history, 2),
  );

  const verify = Effect.gen(function* () {
    expect(yield* resolveWorkspace({ type: "project", projectKey: "project" })).toEqual(
      before.workspace,
    );
    expect(yield* findAccess("token-hash")).toEqual(before.grant);
    expect(yield* listSources(before.workspace.id)).toEqual([]);
    const sql = yield* SqlClient.SqlClient;
    // These are the original migration IDs and SQL hashes from installed databases.
    const ledger =
      yield* sql`select migration_id, name from workspace_migrations order by migration_id limit 3`;
    expect(ledger).toEqual([
      { migration_id: 1, name: "b4e9a7f90e618ca6f98d92e574657a0341c4e816e2caaa73c272ea6e8a2ef313" },
      { migration_id: 2, name: "8b9753cb08fea10a158eb0fe85d061c6aa08ba358e4306fb035aeed33de495a3" },
      { migration_id: 3, name: "6490b8b54bd6340a51082dc5f6d5a8142ba91fe790db14f00166e33e50b822e8" },
    ]);
  });
  await run(data.path, verify);
  await run(data.path, verify);
}, 20_000);

function expectDivergence(error: Error, migration: number) {
  expect(error).toMatchObject({ kind: "BadState" });
  expect(error.message).toContain(`migration ${migration}`);
}

test("an upgrade refuses a divergent migration history before applying pending SQL", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-history-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      expectDivergence(yield* Effect.flip(migrate(history, 1)), 2);
      yield* sql`UPDATE workspace_migrations SET name = 'different' WHERE migration_id = 1`;
      expectDivergence(yield* Effect.flip(migrateDatabase), 1);

      yield* sql`DELETE FROM workspace_migrations WHERE migration_id = 1`;
      expectDivergence(yield* Effect.flip(migrateDatabase), 1);
      expect(yield* sql`SELECT to_regclass('public.workspace_sources') AS sources`).toEqual([
        { sources: null },
      ]);
    }),
    migrate(history, 2),
  );
}, 20_000);

test("the migrated Workspace tables agree with the declared schema and committed types", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-schema-"));
  const inspect = Effect.gen(function* () {
    const config = yield* postgres(data.path);
    yield* Effect.provide(migrateDatabase, PgClient.layer(config));
    const url = new URL(
      `postgres://${config.username}@localhost:${config.port}/${config.database}`,
    );
    url.searchParams.set("host", config.host);
    expect(() =>
      execFileSync("vp", ["run", "--filter", "@friction/app", "check-migrations"], {
        env: { ...process.env, FRICTION_TEST_DATABASE_URL: url.href },
      }),
    ).not.toThrow();
  });
  await Effect.runPromise(Effect.scoped(inspect));
}, 20_000);
