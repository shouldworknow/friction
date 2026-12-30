import {
  authenticate,
  grantAccess,
  inWorkspace,
  withoutPermission,
} from "@friction/access/testing";
import { randomUUID } from "node:crypto";
import { Effect } from "effect";
import { SqlClient, type SqlError } from "effect/sql";
import { beforeAll, expect, test } from "vite-plus/test";
import { answer, openDatabase, request, session } from "../../testing/sources.ts";

let database: Awaited<ReturnType<typeof openDatabase>>;

beforeAll(async () => {
  database = await openDatabase();

  return () => database[Symbol.asyncDispose]();
}, 30_000);

// These statements skip the queries and permission checks that name a Workspace.
const execute = (statement: string, parameters: unknown[] = []) =>
  Effect.flatMap(SqlClient.SqlClient, (sql) => sql.unsafe(statement, parameters));

const refusal = (statement: Effect.Effect<unknown, SqlError.SqlError, SqlClient.SqlClient>) =>
  database.run(Effect.flip(statement)).then((error) => String(error.reason.cause));

async function openWorkspace() {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(session(request, answer));
  await workspace.grantAccess("codex");
  const inside = (statement: string, parameters?: unknown[]) =>
    inWorkspace(withoutPermission(workspace.id), execute(statement, parameters));

  const investigation = `inv_${randomUUID()}`;
  await database.run(
    inside(
      "insert into investigations (id, workspace_id, analyst, started_at) values ($1, $2, 'codex', now())",
      [investigation, workspace.id],
    ),
  );
  await database.run(
    inside("insert into investigation_sources values ($1, 1, $2, 2)", [investigation, source.id]),
  );
  await database.run(
    inside("insert into investigation_findings values ($1, 1, '{}')", [investigation]),
  );
  await database.run(
    inside("insert into investigation_comparisons values ($1, 'A change', null, null, 0)", [
      investigation,
    ]),
  );
  return { ...workspace, source, investigation, inside };
}

const anyRecord = `'{"kind":"request","turn":1,"line":1,"text":"Planted"}', '1', '1'`;

test("a statement without a Workspace filter reads only the acting Workspace", async () => {
  const workspace = await openWorkspace();
  await openWorkspace();

  const visible = await database.run(
    Effect.all({
      sources: workspace.inside("select id from workspace_sources"),
      records: workspace.inside("select distinct source_id as id from source_records"),
      grants: workspace.inside("select workspace_id as id from workspace_grants"),
      investigations: workspace.inside("select id from investigations"),
      examined: workspace.inside("select investigation_id as id from investigation_sources"),
      findings: workspace.inside("select investigation_id as id from investigation_findings"),
      comparisons: workspace.inside("select investigation_id as id from investigation_comparisons"),
    }),
  );

  expect(visible).toEqual({
    sources: [{ id: workspace.source.id }],
    records: [{ id: workspace.source.id }],
    grants: [{ id: workspace.id }],
    investigations: [{ id: workspace.investigation }],
    examined: [{ id: workspace.investigation }],
    findings: [{ id: workspace.investigation }],
    comparisons: [{ id: workspace.investigation }],
  });
});

test.for([
  "workspace_sources",
  "source_records",
  "workspace_grants",
  "investigations",
  "investigation_sources",
  "investigation_findings",
  "investigation_comparisons",
])("reading %s fails until the transaction names a Workspace", async (table) => {
  await openWorkspace();

  expect(await refusal(execute(`select * from ${table}`))).toMatch(
    /friction\.workspace_id|invalid input syntax for type uuid/,
  );
});

test("one Workspace can't add to another", async () => {
  const workspace = await openWorkspace();
  const other = await openWorkspace();
  const statements = [
    workspace.inside("insert into workspace_sources values ('src_planted', $1, 'codex', '1')", [
      other.id,
    ]),
    workspace.inside(`insert into source_records values ($1, 3, ${anyRecord})`, [other.source.id]),
    workspace.inside(
      "insert into workspace_grants values (gen_random_uuid(), $1, 'planted', 'planted')",
      [other.id],
    ),
    workspace.inside(
      "insert into investigations (id, workspace_id, analyst, started_at) values ('inv_planted', $1, 'codex', now())",
      [other.id],
    ),
    workspace.inside("insert into investigation_sources values ($1, 9, 'src_planted', 1)", [
      other.investigation,
    ]),
    workspace.inside("insert into investigation_findings values ($1, 9, '{}')", [
      other.investigation,
    ]),
    workspace.inside(
      "insert into investigation_comparisons values ($1, 'Planted', null, null, 0)",
      [other.investigation],
    ),
  ];

  for (const statement of statements)
    expect(await refusal(statement)).toMatch(/violates row-level security policy/);
});

// PostgreSQL checks a foreign key without row-level security, so it finds the other one's Finding.
test("a Comparison can't check a Finding of another Workspace", async () => {
  const workspace = await openWorkspace();
  const other = await openWorkspace();
  const investigation = `inv_${randomUUID()}`;
  await database.run(
    workspace.inside(
      "insert into investigations (id, workspace_id, analyst, started_at) values ($1, $2, 'codex', now())",
      [investigation, workspace.id],
    ),
  );
  const checking = (finding: string) =>
    workspace.inside("insert into investigation_comparisons values ($1, 'A change', $2, 1, 0)", [
      investigation,
      finding,
    ]);

  expect(await refusal(checking(other.investigation))).toMatch(
    /violates row-level security policy/,
  );
  await database.run(checking(workspace.investigation));
});

test("one Workspace can't change or remove what belongs to another", async () => {
  const workspace = await openWorkspace();
  const other = await openWorkspace();

  await database.run(workspace.inside("delete from workspace_sources"));
  await database.run(workspace.inside("update workspace_grants set client = 'changed'"));
  await database.run(workspace.inside("delete from workspace_grants"));
  await database.run(
    workspace.inside("update investigations set outcome = 'failed', ended_at = now()"),
  );
  await database.run(workspace.inside("delete from investigations"));

  expect(await workspace.listSources()).toEqual([]);
  expect(await other.listSources()).toEqual([other.source]);
  expect(await database.run(other.inside("select client from workspace_grants"))).toEqual([
    { client: "codex" },
  ]);
  expect(await database.run(other.inside("select id, outcome from investigations"))).toEqual([
    { id: other.investigation, outcome: null },
  ]);
});

test("a credential finds only its own grant", async () => {
  const workspace = await database.createWorkspace();
  await workspace.grantAccess("another");
  const id = withoutPermission(workspace.id);
  const { grant } = await database.run(inWorkspace(id, grantAccess(id, "codex", "token-hash")));

  const visible = Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    return yield* sql.withTransaction(
      Effect.andThen(authenticate("token-hash"), sql`select id from workspace_grants`),
    );
  });

  expect(await database.run(visible)).toEqual([{ id: grant.id }]);
});

test.for([
  "update source_records set position = 9",
  "delete from source_records",
  "update investigations set question = 'Another'",
  "update investigation_findings set finding = '{}'",
])("what was saved can't be rewritten with %s", async (statement) => {
  const workspace = await openWorkspace();

  expect(await refusal(workspace.inside(statement))).toMatch(/permission denied/);
});

test("only Workspace names and project links are visible across Workspaces", async () => {
  const shared = await database.run(
    execute(`select relname as name from pg_class
      where relkind in ('r', 'p', 'v', 'm') and not relrowsecurity
        and relnamespace not in ('pg_catalog'::regnamespace, 'information_schema'::regnamespace)
        and has_any_column_privilege(oid, 'select')
      order by relname`),
  );

  expect(shared).toEqual([{ name: "workspace_projects" }, { name: "workspaces" }]);
});
