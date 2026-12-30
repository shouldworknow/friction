import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getTableName } from "drizzle-orm";
import * as schema from "./schema.ts";
import { tableOwners } from "./types.ts";
import { PgClient } from "@effect/sql-pg";
import { migrate } from "@friction/database/migrations";
import { authenticate, developer, grantAccess, withoutPermission } from "@friction/access/testing";
import { readInvestigation } from "@friction/investigations";
import { InvestigationId } from "@friction/investigations/core";
import { type RedactedRecord, SourceId } from "@friction/sources/core";
import { sourceSummaries } from "@friction/sources";
import { readSource } from "@friction/sources/testing";
import { answer, lookup, lookupResult, request } from "../testing/sources.ts";
import { createWorkspace, initializeWorkspace, resolveWorkspace } from "../testing/workspaces.ts";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { beforeAll, describe, expect, test } from "vite-plus/test";
import { history, migrateDatabase } from "./migrate.ts";
import { postgres } from "../runtime/local/postgres.ts";
import { run, runAsOwner } from "../testing/database.ts";

test("every application table has exactly one owner for type generation", () => {
  const tables = Object.values(schema).map((table) => getTableName(table));
  const owned = Object.values(tableOwners)
    .flat()
    .map((table) => getTableName(table));
  expect(owned.toSorted()).toEqual([...new Set(tables)].toSorted());
});

const beforeSources = migrate(history, 2);

const ledger = Effect.flatMap(
  SqlClient.SqlClient,
  (sql) => sql`select migration_id, name from workspace_migrations order by migration_id`,
);

const sourcesTable = Effect.flatMap(
  SqlClient.SqlClient,
  (sql) => sql`select to_regclass('public.workspace_sources') as name`,
);

describe("upgrading an installation from before Sources", () => {
  let data: ReturnType<typeof mkdtempDisposableSync>;
  let workspace: Effect.Success<ReturnType<typeof initializeWorkspace>>;
  let grant: Effect.Success<ReturnType<typeof grantAccess>>["grant"];

  beforeAll(async () => {
    data = mkdtempDisposableSync(join(tmpdir(), "friction-upgrade-"));
    await runAsOwner(
      data.path,
      Effect.gen(function* () {
        workspace = yield* initializeWorkspace("project", "harbor");
        ({ grant } = yield* grantAccess(withoutPermission(workspace.id), "codex", "token-hash"));
      }),
      beforeSources,
    );
    await run(data.path, Effect.void);

    return () => data.remove();
  }, 20_000);

  test("keeps the project's Workspace", async () => {
    const resolved = await run(
      data.path,
      resolveWorkspace({ type: "project", projectKey: "project" }),
    );

    expect(resolved).toEqual(workspace);
  }, 20_000);

  test("keeps its grants", async () => {
    expect(await run(data.path, authenticate("token-hash"))).toEqual(grant);
  }, 20_000);

  test("keeps the recorded IDs and hashes of the original migrations", async () => {
    expect((await runAsOwner(data.path, ledger)).slice(0, 3)).toEqual([
      { migration_id: 1, name: "b4e9a7f90e618ca6f98d92e574657a0341c4e816e2caaa73c272ea6e8a2ef313" },
      { migration_id: 2, name: "8b9753cb08fea10a158eb0fe85d061c6aa08ba358e4306fb035aeed33de495a3" },
      { migration_id: 3, name: "6490b8b54bd6340a51082dc5f6d5a8142ba91fe790db14f00166e33e50b822e8" },
    ]);
  }, 20_000);
});

/** Saves a Source as Friction did before it kept when a Record was imported. */
const saveSource = Effect.fn(function* (workspaceId: string, ...records: RedactedRecord[]) {
  const sql = yield* SqlClient.SqlClient;
  const id = SourceId.make(`src_${randomUUID()}`);
  yield* sql`insert into workspace_sources (id, workspace_id, type, external_id)
    values (${id}, ${workspaceId}, 'codex', ${randomUUID()})`;
  for (const [index, record] of records.entries())
    yield* sql`insert into source_records (source_id, position, record, importer_version, redaction_version)
      values (${id}, ${index + 1}, ${JSON.stringify(record)}::jsonb, '1', '1')`;
  return id;
});

test("Sources saved before row-level security stay readable", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-isolation-"));
  const before = await runAsOwner(
    data.path,
    Effect.gen(function* () {
      const harbor = yield* createWorkspace("harbor");
      return { workspaceId: harbor.id, sourceId: yield* saveSource(harbor.id, request, answer) };
    }),
    migrate(history, 3),
  );

  const saved = await run(data.path, readSource(before.workspaceId, before.sourceId));

  expect(saved).toMatchObject({ records: [request, answer] });
}, 20_000);

test("Investigations saved before Comparisons stay readable", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-comparisons-"));
  const id = InvestigationId.make(`inv_${randomUUID()}`);
  const source = `src_${randomUUID()}`;
  const finding = {
    title: "Agents guess",
    summary: "One agent guessed.",
    whatHappened: [{ statement: "It guessed.", evidence: [`${source}.R1`] }],
    exceptions: [],
    whyItMatters: "It costs a call.",
    whatMightHelp: null,
  };
  const permission = await runAsOwner(
    data.path,
    Effect.gen(function* () {
      const harbor = yield* createWorkspace("harbor");
      const sql = yield* SqlClient.SqlClient;
      yield* sql`insert into investigations (id, workspace_id, analyst, started_at, ended_at, outcome)
        values (${id}, ${harbor.id}, 'claude', now(), now(), 'finished')`;
      yield* sql`insert into investigation_sources (investigation_id, position, source_id, records)
        values (${id}, 1, ${source}, 3)`;
      yield* sql`insert into investigation_findings (investigation_id, position, finding)
        values (${id}, 1, ${JSON.stringify(finding)}::json)`;
      return developer.authorize("investigations.read", harbor.id);
    }),
    migrate(history, 5),
  );

  const saved = await run(data.path, readInvestigation(permission, id));

  expect(saved).toMatchObject({
    kind: "question",
    question: null,
    sources: [{ id: source, records: 3 }],
    findings: [finding],
  });
}, 20_000);

test("what was saved before Friction kept these facts doesn't pretend to know them", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-provenance-"));
  const id = `inv_${randomUUID()}`;
  await runAsOwner(
    data.path,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const harbor = yield* createWorkspace("harbor");
      yield* saveSource(harbor.id, request);
      yield* sql`insert into investigations (id, workspace_id, analyst, started_at)
        values (${id}, ${harbor.id}, 'claude', now())`;
    }),
    migrate(history, 6),
  );

  const saved = await runAsOwner(
    data.path,
    Effect.flatMap(
      SqlClient.SqlClient,
      (sql) => sql`select imported_at, model, prompt_version from source_records, investigations`,
    ),
  );

  expect(saved).toEqual([{ imported_at: null, model: null, prompt_version: null }]);
}, 20_000);

const at = (minute: number) => `2026-02-01T10:0${minute}:00.000Z`;

test("Records saved before their facts had columns are listed as before", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-columns-"));
  const failed = { ...lookupResult, status: "failed", timestamp: at(2) } as const;
  const { workspaceId, sourceId } = await runAsOwner(
    data.path,
    Effect.gen(function* () {
      const harbor = yield* createWorkspace("harbor");
      const asked = { ...request, timestamp: at(1) };
      return {
        workspaceId: harbor.id,
        sourceId: yield* saveSource(harbor.id, asked, lookup, failed, answer),
      };
    }),
    migrate(history, 8),
  );

  const permission = developer.authorize("sources.list", workspaceId);

  expect(await run(data.path, sourceSummaries(permission))).toEqual([
    {
      id: sourceId,
      title: request.text,
      agent: "codex",
      records: 4,
      servers: [lookup.server],
      calls: 1,
      failedCalls: 1,
      startedAt: at(1),
    },
  ]);
  const kept = Effect.flatMap(
    SqlClient.SqlClient,
    (sql) => sql`select kind, action_position::int as action, happened_at as at
      from source_records order by position`,
  );
  expect(await runAsOwner(data.path, kept)).toEqual([
    { kind: "request", action: null, at: at(1) },
    { kind: "action", action: null, at: null },
    { kind: "feedback", action: 2, at: at(2) },
    { kind: "agent", action: null, at: null },
  ]);
}, 20_000);

test.each([
  { problem: "changed", change: "update workspace_migrations set name = 'different'" },
  { problem: "missing", change: "delete from workspace_migrations" },
])(
  "an upgrade stops at a $problem migration before applying new ones",
  async ({ change }) => {
    using data = mkdtempDisposableSync(join(tmpdir(), "friction-history-"));
    const { error, sources } = await runAsOwner(
      data.path,
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient;
        yield* sql.unsafe(`${change} where migration_id = 1`);
        return { error: yield* Effect.flip(migrateDatabase), sources: yield* sourcesTable };
      }),
      beforeSources,
    );

    expect(error).toMatchObject({ kind: "BadState" });
    expect(error.message).toContain("migration 1");
    expect(sources).toEqual([{ name: null }]);
  },
  20_000,
);

test("an older Friction refuses a database from a newer one", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-newer-"));

  const error = await runAsOwner(data.path, Effect.flip(migrate(history, 1)), beforeSources);

  expect(error).toMatchObject({ kind: "BadState" });
  expect(error.message).toContain("migration 2");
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
