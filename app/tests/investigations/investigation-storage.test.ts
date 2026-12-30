import { randomUUID } from "node:crypto";
import { existsSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { PermissionRefused } from "@friction/access/core";
import { developer, inWorkspace, withoutPermission } from "@friction/access/testing";
import type { AnalystName } from "@friction/analysis/core";
import { answered, completed, installClaude, installCodex } from "@friction/analysis/testing";
import {
  deleteInvestigation,
  hostInvestigations,
  investigate,
  listInvestigations,
  readInvestigation,
  reviewSourceRemoval,
  startComparison,
  stopInvestigation,
} from "@friction/investigations";
import { InvestigationId } from "@friction/investigations/core";
import { SourceId } from "@friction/sources/core";
import { Effect, Exit } from "effect";
import { SqlClient } from "effect/sql";
import { afterEach, assert, beforeAll, expect, test, vi } from "vite-plus/test";
import { installEndlessAnalyst, investigated } from "../../testing/analyses.ts";
import { answer, openDatabase, request, session } from "../../testing/sources.ts";

let database: Awaited<ReturnType<typeof openDatabase>>;

beforeAll(async () => {
  database = await openDatabase();

  return () => database[Symbol.asyncDispose]();
}, 30_000);
afterEach(() => {
  vi.unstubAllEnvs();
});

/** What a server that stopped during an Analysis leaves: an Investigation that never ended. */
async function leftByAStoppedServer() {
  const workspace = await database.createWorkspace();
  const id = InvestigationId.make(`inv_${randomUUID()}`);
  const started = Effect.flatMap(
    SqlClient.SqlClient,
    (sql) => sql`insert into investigations (id, workspace_id, analyst, started_at)
      values (${id}, ${workspace.id}, 'claude', '2026-02-01T10:00:00Z')`,
  );
  await database.run(inWorkspace(withoutPermission(workspace.id), started));
  return { workspace, id };
}

test("an Investigation that a stopped server left is interrupted, and can be deleted", async () => {
  const { workspace, id } = await leftByAStoppedServer();

  const listed = await database.run(
    listInvestigations(developer.authorize("investigations.list", workspace.id)),
  );
  expect(listed).toMatchObject([
    { id, question: null, progress: "interrupted", startedAt: "2026-02-01T10:00:00.000Z" },
  ]);

  const removal = developer.authorize("investigations.delete", workspace.id);
  expect(await database.run(deleteInvestigation(removal, id))).toBe(true);
  expect(await database.run(deleteInvestigation(removal, id))).toBe(false);
});

const saving = (workspaceId: string, save: Effect.Effect<unknown, unknown, SqlClient.SqlClient>) =>
  database.run(inWorkspace(withoutPermission(workspaceId), save));

/** Saves an Investigation as a Comparison. */
const asComparison = (id: InvestigationId) =>
  Effect.flatMap(
    SqlClient.SqlClient,
    (sql) => sql`insert into investigation_comparisons (investigation_id, change, baseline_removed)
      values (${id}, 'The error names the free day.', 0)`,
  );

test("a Comparison that finished without a result is still read as one", async () => {
  const workspace = await database.createWorkspace();
  const id = InvestigationId.make(`inv_${randomUUID()}`);
  const finished = Effect.flatMap(
    SqlClient.SqlClient,
    (sql) => sql`insert into investigations
      (id, workspace_id, question, analyst, started_at, ended_at, outcome)
      values (${id}, ${workspace.id}, 'Do they look?', 'claude', now(), now(), 'finished')`,
  );
  await saving(workspace.id, finished);
  await saving(workspace.id, asComparison(id));

  const change = "The error names the free day.";
  const none = { improvements: 0, regressions: 0, unchanged: false, unclear: false };
  expect(
    await database.run(
      listInvestigations(developer.authorize("investigations.list", workspace.id)),
    ),
  ).toMatchObject([{ id, kind: "comparison", progress: "finished", change, ...none }]);
  expect(
    await database.run(
      readInvestigation(developer.authorize("investigations.read", workspace.id), id),
    ),
  ).toMatchObject({
    id,
    progress: "finished",
    kind: "comparison",
    change,
    finding: null,
    result: null,
  });
});

test("a Comparison whose result has another form can't be read", async () => {
  const { workspace, id } = await leftByAStoppedServer();
  await saving(workspace.id, asComparison(id));
  await saving(
    workspace.id,
    Effect.flatMap(
      SqlClient.SqlClient,
      (sql) => sql`insert into investigation_findings (investigation_id, position, finding)
        values (${id}, 1, '{"title": "Agents guess"}')`,
    ),
  );
  const reading = readInvestigation(developer.authorize("investigations.read", workspace.id), id);

  await expect(database.run(reading)).rejects.toMatchObject({ _tag: "UnreadableInvestigation" });
});

test("a Finding counts as citing a Source even if this version can't read it", async () => {
  const { workspace, id } = await leftByAStoppedServer();
  const source = SourceId.make(`src_${randomUUID()}`);
  const evidence = [`${source}.R1`];
  // PostgreSQL keeps an escaped NUL in JSON, but can't read it as text.
  const findings = [
    { title: "Null \u0000", evidence },
    { other: evidence },
    { title: "Elsewhere" },
  ];
  const kept = Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    for (const [index, finding] of findings.entries())
      yield* sql`insert into investigation_findings (investigation_id, position, finding)
        values (${id}, ${index + 1}, ${JSON.stringify(finding)}::json)`;
  });
  await database.run(inWorkspace(withoutPermission(workspace.id), kept));
  const review = (workspaceId: string) =>
    reviewSourceRemoval(
      {
        list: developer.authorize("investigations.list", workspaceId),
        read: developer.authorize("investigations.read", workspaceId),
      },
      source,
    );

  expect((await database.run(review(workspace.id))).investigations).toEqual([
    {
      id,
      findings: 3,
      citing: ["Null \u0000", "A Finding that this version of Friction can't read"],
    },
  ]);
  const other = await database.createWorkspace();
  expect((await database.run(review(other.id))).investigations).toEqual([]);
});

test.for([
  "update investigations set outcome = 'lost', ended_at = now() where id = $1",
  "insert into investigation_sources values ($1, 0, 'src_1', 1)",
  "insert into investigation_sources values ($1, 1, 'src_1', -1)",
  "insert into investigation_findings values ($1, 0, '{}')",
  "insert into investigation_findings values ($1, 1, '{}', 'better')",
  "insert into investigation_comparisons values ($1, 'A change', $1, null, 0)",
  "insert into investigation_comparisons values ($1, 'A change', null, 1, 0)",
  "insert into investigation_comparisons values ($1, 'A change', null, null, -1)",
])("an Investigation can't be saved in a state it can't be in: %s", async (statement) => {
  const { workspace, id } = await leftByAStoppedServer();
  const save = Effect.flatMap(SqlClient.SqlClient, (sql) => sql.unsafe(statement, [id]));

  const error = await database.run(Effect.flip(inWorkspace(withoutPermission(workspace.id), save)));

  expect(String(error.reason.cause)).toMatch(/violates check constraint/);
});

/** Investigates a new Workspace's only Source, and looks up what was saved of how it was analyzed. */
async function analyzedBy(analyst: AnalystName, question?: string) {
  const workspace = await database.createWorkspace();
  await workspace.importSession(session(request, answer));
  await database.run(
    investigate(
      {
        investigate: developer.authorize("investigations.start", workspace.id),
        read: developer.authorize("sources.read", workspace.id),
      },
      { sources: undefined, question, analyst, agentHome: undefined, hidden: [] },
    ),
  );
  const saved = Effect.flatMap(
    SqlClient.SqlClient,
    (sql) => sql<{ model: string; prompt: string }>`
      select model, prompt_version as prompt from investigations`,
  );
  const [method] = await database.run(inWorkspace(withoutPermission(workspace.id), saved));
  assert(method);
  return method;
}

test("an Investigation keeps the model it asked for and the version of what it told it", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
  const codex = installCodex(dir.path);
  const first = await analyzedBy("codex");
  expect(codex.invocation()).toMatchObject({
    args: expect.arrayContaining(["--model", first.model]) as unknown,
  });

  using claude = installClaude({ events: [answered({ findings: [] })] });
  const second = await analyzedBy("claude", "Did they look first?");
  expect(claude.invocation().args).toEqual(expect.arrayContaining(["--model", second.model]));

  expect(first.model).not.toBe(second.model);
  // Both agents get the same prompt, and what someone asks isn't part of its version.
  expect(first.prompt).toMatch(/^[0-9a-f]{16}$/);
  expect(second.prompt).toBe(first.prompt);
});

test("a Comparison keeps another prompt version than a question", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(session(request, answer));
  const finding = {
    title: "Agents guess",
    summary: "One agent guessed.",
    whatHappened: [{ statement: "It guessed.", evidence: [`${source.id}.R2`] }],
    exceptions: [],
    whyItMatters: "It costs a call.",
    whatMightHelp: null,
  };
  const { id } = await database.run(investigated(workspace.id, { findings: [finding] }));
  const later = await workspace.importSession({
    ...session(request, answer),
    externalId: randomUUID(),
  });
  using dir = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
  installCodex(dir.path);

  await database.run(
    startComparison(
      {
        investigate: developer.authorize("investigations.start", workspace.id),
        read: developer.authorize("sources.read", workspace.id),
        list: developer.authorize("sources.list", workspace.id),
      },
      {
        finding: { investigation: id, number: 1 },
        after: [later.source.id],
        change: "The error names the free day.",
        analyst: "codex",
        agentHome: undefined,
        hidden: [],
      },
    ),
  );
  const list = listInvestigations(developer.authorize("investigations.list", workspace.id));
  await vi.waitFor(
    async () =>
      expect(await database.run(list)).not.toContainEqual(
        expect.objectContaining({ progress: "underWay" }),
      ),
    5000,
  );

  const versions = Effect.flatMap(
    SqlClient.SqlClient,
    (sql) =>
      sql`select distinct prompt_version from investigations where prompt_version is not null`,
  );
  expect(await database.run(inWorkspace(withoutPermission(workspace.id), versions))).toHaveLength(
    2,
  );
});

test("permission to read an Investigation doesn't allow deleting it", async () => {
  const { workspace, id } = await leftByAStoppedServer();
  const reading = developer.authorize("investigations.read", workspace.id);

  await expect(
    database.run(
      // @ts-expect-error Reading an Investigation does not authorize deleting it.
      deleteInvestigation(reading, id),
    ),
  ).rejects.toBeInstanceOf(PermissionRefused);

  expect(await database.run(readInvestigation(reading, id))).toMatchObject({ id });
});

test("an Investigation can't keep what another Workspace's Records say", async () => {
  const workspace = await database.createWorkspace();
  const other = await database.createWorkspace();
  await other.importSession(session(request, answer));

  const investigating = investigate(
    {
      investigate: developer.authorize("investigations.start", workspace.id),
      read: developer.authorize("sources.read", other.id),
    },
    { sources: undefined, question: undefined, analyst: "codex", agentHome: undefined, hidden: [] },
  );

  await expect(database.run(investigating)).rejects.toBeInstanceOf(PermissionRefused);
});

test("a server that is stopping starts no Investigation", async () => {
  const workspace = await database.createWorkspace();
  await workspace.importSession(session(request, answer));
  const { context, stop } = hostInvestigations();
  await database.run(stop);

  const investigating = investigate(
    {
      investigate: developer.authorize("investigations.start", workspace.id),
      read: developer.authorize("sources.read", workspace.id),
    },
    { sources: undefined, question: undefined, analyst: "codex", agentHome: undefined, hidden: [] },
  );

  const exit = await database.run(Effect.exit(Effect.provide(investigating, context)));
  expect(Exit.hasInterrupts(exit)).toBe(true);
  expect(
    await database.run(
      listInvestigations(developer.authorize("investigations.list", workspace.id)),
    ),
  ).toEqual([]);
});

test("whoever waits for an Investigation hears that someone stopped it", async () => {
  const workspace = await database.createWorkspace();
  await workspace.importSession(session(request, answer));
  using analyst = installEndlessAnalyst();
  const list = listInvestigations(developer.authorize("investigations.list", workspace.id));
  const investigating = investigate(
    {
      investigate: developer.authorize("investigations.start", workspace.id),
      read: developer.authorize("sources.read", workspace.id),
    },
    { sources: undefined, question: undefined, analyst: "codex", agentHome: undefined, hidden: [] },
  );

  const waiting = database.run(Effect.flip(investigating));
  await vi.waitFor(() => expect(existsSync(analyst.started)).toBe(true), 5000);
  const [underWay] = await database.run(list);
  assert(underWay);
  const stopping = developer.authorize("investigations.stop", workspace.id);
  await database.run(stopInvestigation(stopping, underWay.id));

  expect(await waiting).toHaveProperty("_tag", "InvestigationCancelled");
  expect(await database.run(list)).toMatchObject([{ id: underWay.id, progress: "cancelled" }]);
});

/** Keeps an Investigation from being changed until it's released. */
async function heldBack(workspaceId: string, id: InvestigationId) {
  const [held, release] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
  const holding = saving(
    workspaceId,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* sql`select from investigations where id = ${id} for update`;
      held.resolve();
      yield* Effect.promise(() => release.promise);
    }),
  );
  await Promise.race([held.promise, holding]);
  return {
    release: () => {
      release.resolve();
      return holding;
    },
  };
}

const waitingForALock = Effect.flatMap(
  SqlClient.SqlClient,
  (sql) => sql`select from pg_stat_activity where wait_event_type = 'Lock'`,
);

test("an Investigation that is stopped while its Findings are being saved has finished", async () => {
  const workspace = await database.createWorkspace();
  await workspace.importSession(session(request, answer));
  using dir = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
  const mayAnswer = join(dir.path, "may-answer");
  installCodex(dir.path, {
    waitsFor: mayAnswer,
    events: JSON.stringify(completed),
    result: JSON.stringify({ findings: [] }),
  });
  const list = listInvestigations(developer.authorize("investigations.list", workspace.id));

  const waiting = database.run(
    investigate(
      {
        investigate: developer.authorize("investigations.start", workspace.id),
        read: developer.authorize("sources.read", workspace.id),
      },
      {
        sources: undefined,
        question: undefined,
        analyst: "codex",
        agentHome: undefined,
        hidden: [],
      },
    ),
  );
  const { id } = await vi.waitFor(async () => {
    const [underWay] = await database.run(list);
    assert(underWay);
    return underWay;
  });
  const row = await heldBack(workspace.id, id);
  writeFileSync(mayAnswer, "");
  await vi.waitFor(async () => expect(await database.run(waitingForALock)).toHaveLength(1), 5000);
  const stopping = developer.authorize("investigations.stop", workspace.id);
  const stopped = database.run(stopInvestigation(stopping, id));
  await pause(100);
  await row.release();

  expect(await waiting).toMatchObject({ investigation: { id, findings: [] }, isSaved: true });
  await stopped;
  expect(await database.run(list)).toMatchObject([{ id, progress: "finished" }]);
});

// Ctrl+C reaches the analyst as well as Friction, which can hear of the analyst's end first.
test.each([
  ["is killed", "kill -9 $$"],
  ["exits by itself", "exit 130"],
])(
  "an analyst that %s just before Friction stops leaves an interrupted Investigation",
  async (_, end) => {
    const workspace = await database.createWorkspace();
    await workspace.importSession(session(request, answer));
    using dir = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
    const ending = join(dir.path, "ending");
    writeFileSync(
      join(dir.path, "codex"),
      `#!/bin/sh\n[ "$1" = --version ] && echo codex-cli 0.180.0 && exit\n: > "${ending}"\n${end}\n`,
      { mode: 0o700 },
    );
    vi.stubEnv("PATH", dir.path);
    const { context, stop } = hostInvestigations();
    const investigating = investigate(
      {
        investigate: developer.authorize("investigations.start", workspace.id),
        read: developer.authorize("sources.read", workspace.id),
      },
      {
        sources: undefined,
        question: undefined,
        analyst: "codex",
        agentHome: undefined,
        hidden: [],
      },
    );

    const ended = database.run(Effect.exit(Effect.provide(investigating, context)));
    await vi.waitFor(() => expect(existsSync(ending)).toBe(true), { interval: 5, timeout: 5000 });
    await pause(100);
    await database.run(stop);

    expect(Exit.hasInterrupts(await ended)).toBe(true);
    expect(
      await database.run(
        listInvestigations(developer.authorize("investigations.list", workspace.id)),
      ),
    ).toMatchObject([{ progress: "interrupted" }]);
  },
);
