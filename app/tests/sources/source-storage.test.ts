import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inspect } from "node:util";
import { PermissionRefused } from "@friction/access/core";
import { developer, inWorkspace, withoutPermission } from "@friction/access/testing";
import { removeSource } from "@friction/sources";
import type { RedactedRecord } from "@friction/sources/core";
import { listSources, readSource } from "@friction/sources/testing";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { assert, beforeAll, expect, test } from "vite-plus/test";
import { run } from "../../testing/database.ts";
import { sessionId } from "../../testing/imports.ts";
import {
  answer,
  followUp,
  importSession,
  lookup,
  lookupResult,
  openDatabase,
  request,
  session,
  versions,
} from "../../testing/sources.ts";
import { createWorkspace } from "../../testing/workspaces.ts";

let database: Awaited<ReturnType<typeof openDatabase>>;

beforeAll(async () => {
  database = await openDatabase();

  return () => database[Symbol.asyncDispose]();
}, 30_000);

/** Runs a statement that no operation has. */
const directly = <Row extends object>(workspaceId: string, statement: string) =>
  database.run(
    inWorkspace(
      withoutPermission(workspaceId),
      Effect.flatMap(SqlClient.SqlClient, (sql) => sql.unsafe<Row>(statement)),
    ),
  );

const conversation = session(request, answer);
const continued = session(request, answer, followUp);
const outdated = expect.objectContaining({ _tag: "StalePreview" }) as unknown;

test("a first import creates a Source that keeps the Records in order", async () => {
  const workspace = await database.createWorkspace();

  const { outcome, added, source } = await workspace.importSession(conversation);

  expect({ outcome, added }).toEqual({ outcome: "created", added: 2 });
  expect(await workspace.listSources()).toEqual([source]);
  expect(await workspace.readSource(source.id)).toEqual({
    id: source.id,
    type: "codex",
    externalId: sessionId,
    recordCount: 2,
    records: [
      { ...request, ...versions, position: 1, ref: `${source.id}.R1` },
      { ...answer, ...versions, position: 2, ref: `${source.id}.R2` },
    ],
  });
});

test("a saved Source survives a restart", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-restart-"));
  const { workspaceId, saved } = await run(
    data.path,
    Effect.gen(function* () {
      const workspace = yield* createWorkspace("Harbor");
      const { source } = yield* importSession(workspace, conversation);
      return { workspaceId: workspace.id, saved: source };
    }),
  );

  const afterRestart = await run(
    data.path,
    Effect.all({
      sources: listSources(workspaceId),
      source: readSource(workspaceId, saved.id),
    }),
  );

  expect(afterRestart.sources).toEqual([saved]);
  expect(afterRestart.source).toMatchObject({ records: conversation.records });
}, 20_000);

test("overlapping Actions keep their own Feedback and exact numbers", async () => {
  const workspace = await database.createWorkspace();
  const failedLookup = { ...lookup, line: 5, tool: "capacity", timestamp: "2026-02-01T10:00:00Z" };
  const failure = {
    ...lookupResult,
    line: 5,
    actionPosition: 3,
    status: "failed",
    payloadJson: '{"error":"denied"}',
  } as const;
  const overlapping = session(request, lookup, failedLookup, failure, lookupResult, answer);

  const { source } = await workspace.importSession(overlapping);

  expect(await workspace.readSource(source.id)).toMatchObject({ records: overlapping.records });
});

test("interrupted turns and shortened text stay visible", async () => {
  const workspace = await database.createWorkspace();
  const interrupted = { kind: "omission", line: 8, turn: 2, reason: "interrupted" } as const;
  const shortened = {
    ...request,
    turn: 3,
    line: 10,
    truncated: true,
    originalBytes: 25_000_000,
  } as const;
  const incomplete = session(request, answer, interrupted, shortened);

  const { source } = await workspace.importSession(incomplete);

  expect(await workspace.readSource(source.id)).toMatchObject({ records: incomplete.records });
});

test("importing the same session again changes nothing, even with newer versions or another spelling of its ID", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession({
    ...conversation,
    externalId: sessionId.toUpperCase(),
  });
  const saved = await workspace.readSource(source.id);

  const again = await workspace.importSession({
    ...conversation,
    importerVersion: "3",
    redactionVersion: "4",
  });

  expect(again).toEqual({ outcome: "duplicate", source, added: 0 });
  expect(await workspace.readSource(source.id)).toEqual(saved);
});

test("a continued session adds only its new Records, with their own versions", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);
  const newer = { importerVersion: "3", redactionVersion: "4" };

  const appended = await workspace.importSession({ ...continued, ...newer });

  expect(appended).toEqual({
    outcome: "appended",
    source: { ...source, recordCount: 3 },
    added: 1,
  });
  expect(await workspace.readSource(source.id)).toMatchObject({
    records: [versions, versions, { ...followUp, ...newer, position: 3, ref: `${source.id}.R3` }],
  });
});

test("each Record keeps when it was imported, however late it joined its Source", async () => {
  const workspace = await database.createWorkspace();
  const before = new Date();
  await workspace.importSession(conversation);
  const between = new Date();
  await workspace.importSession(continued);
  const after = new Date();

  const rows = await directly<{ at: Date }>(
    workspace.id,
    "select imported_at as at from source_records order by position",
  );
  const [first, second, third] = rows.map(({ at }) => at);
  assert.isDefined(first);
  assert.isDefined(third);
  expect(second).toEqual(first);
  for (const [time, from, to] of [
    [first, before, between],
    [third, between, after],
  ] as const) {
    expect(time.getTime()).toBeGreaterThanOrEqual(from.getTime());
    expect(time.getTime()).toBeLessThanOrEqual(to.getTime());
  }
});

test("PostgreSQL refuses a second spelling of a session ID", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);

  const respelled = directly(
    workspace.id,
    `insert into workspace_sources
      select 'src_respelled', workspace_id, type, upper(external_id) from workspace_sources`,
  );

  await expect(respelled).rejects.toMatchObject({
    reason: { cause: { constraint: "workspace_sources_external_id_lowercase" } },
  });
  expect(await workspace.listSources()).toEqual([source]);
});

test.for([
  { change: "a missing Record", changed: session(request, answer) },
  {
    change: "an edit, even with new Records after it",
    changed: session({ ...request, text: "[REDACTED]" }, answer, followUp, {
      ...answer,
      turn: 2,
      line: 10,
    }),
  },
])("$change in saved history is a conflict that changes nothing", async ({ changed }) => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(continued);
  const saved = await workspace.readSource(source.id);

  expect(await workspace.importSession(changed)).toEqual({
    outcome: "conflict",
    source,
    added: 0,
  });
  expect(await workspace.readSource(source.id)).toEqual(saved);
});

test("numbers that JavaScript would round to the same value still conflict", async () => {
  const workspace = await database.createWorkspace();
  await workspace.importSession(session(request, lookup, lookupResult));
  const rounded = { ...lookup, payloadJson: '{"id":9007199254740992}' };

  const { outcome } = await workspace.importSession(session(request, rounded, lookupResult));

  expect(outcome).toBe("conflict");
});

test("simultaneous first imports create one Source, however the session ID is written", async () => {
  const workspace = await database.createWorkspace();

  const previews = [
    await workspace.preview(conversation),
    await workspace.preview({ ...conversation, externalId: sessionId.toUpperCase() }),
  ];

  const imports = await Promise.allSettled(previews.map(workspace.confirm));

  expect(imports).toContainEqual({ status: "rejected", reason: outdated });
  const saved = imports.filter((result) => result.status === "fulfilled");
  expect(saved).toMatchObject([{ value: { outcome: "created" } }]);
  expect(await workspace.listSources()).toEqual(saved.map(({ value }) => value.source));
});

test("only one of two different continuations is saved", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);
  const texts = ["One", "Two"];
  const previews = await Promise.all(
    texts.map((text) => workspace.preview(session(request, answer, { ...followUp, text }))),
  );

  const continuations = await Promise.allSettled(previews.map(workspace.confirm));

  expect(continuations).toContainEqual({ status: "rejected", reason: outdated });
  const winner = texts[continuations.findIndex(({ status }) => status === "fulfilled")];
  const saved = await workspace.readSource(source.id);
  expect(saved?.records).toHaveLength(3);
  expect(saved?.records[2]).toMatchObject({ text: winner });
});

const longContinuation = Array.from({ length: 300 }, (_, i) => ({
  ...followUp,
  turn: 2 + i,
  line: 9 + i,
}));

test("a long continuation is saved and compared in full", async () => {
  const workspace = await database.createWorkspace();
  await workspace.importSession(conversation);
  const long = session(request, answer, ...longContinuation);
  const editedAtTheEnd = session(request, answer, ...longContinuation.slice(0, -1), {
    ...followUp,
    turn: 301,
    line: 308,
    text: "Different",
  });

  expect(await workspace.importSession(long)).toMatchObject({ outcome: "appended", added: 300 });
  expect(await workspace.importSession(long)).toMatchObject({ outcome: "duplicate" });
  expect(await workspace.importSession(editedAtTheEnd)).toMatchObject({ outcome: "conflict" });
});

test("a Record too large to read back undoes the whole import", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);
  const saved = await workspace.readSource(source.id);
  const oversized = { ...followUp, turn: 400, line: 400, text: "🚆".repeat(4 * 1024 * 1024) };

  await expect(
    workspace.importSession(session(request, answer, ...longContinuation, oversized)),
  ).rejects.toMatchObject({ _tag: "RecordTooLarge" });

  expect(await workspace.readSource(source.id)).toEqual(saved);
}, 20_000);

const interruption = { kind: "omission", turn: 1, line: 5, reason: "interrupted" } as const;

test.for<{ problem: string; records: [RedactedRecord, ...RedactedRecord[]] }>([
  { problem: "a null character", records: [{ ...request, text: "private\0" }] },
  { problem: "malformed Unicode", records: [{ ...request, text: "private\ud800" }] },
  { problem: "malformed JSON", records: [{ ...lookup, payloadJson: "private" }, lookupResult] },
  {
    problem: "an undeclared field",
    records: [{ ...request, private: "private" } as typeof request],
  },
  { problem: "truncation without the original size", records: [{ ...request, truncated: true }] },
  { problem: "an Action without Feedback", records: [request, lookup] },
  { problem: "Feedback without an Action", records: [request, lookupResult] },
  {
    problem: "two Feedbacks for one Action",
    records: [request, lookup, lookupResult, lookupResult],
  },
  { problem: "Feedback in another turn", records: [request, lookup, { ...lookupResult, turn: 2 }] },
  { problem: "turns out of order", records: [request, { ...answer, turn: 2 }, request] },
  { problem: "an interruption inside a finished turn", records: [request, interruption, answer] },
  { problem: "an interruption at the end", records: [request, { ...interruption, turn: 2 }] },
])("a session with $problem is refused without quoting it", async ({ records }) => {
  const workspace = await database.createWorkspace();

  const failure: unknown = await workspace
    .importSession(session(...records))
    .catch((error: unknown) => error);
  expect(failure).toMatchObject({ _tag: "InvalidSource" });
  expect(inspect(failure)).not.toContain("private");

  expect(await workspace.listSources()).toEqual([]);
});

test("each Workspace has its own copy of a session", async () => {
  const workspace = await database.createWorkspace();
  const other = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);
  expect(await other.listSources()).toEqual([]);

  const { source: copy } = await other.importSession(conversation);

  expect(copy.id).not.toBe(source.id);
  expect(await workspace.listSources()).toEqual([source]);
  expect(await other.listSources()).toEqual([copy]);
});

test("removing a Source leaves copies in other Workspaces", async () => {
  const workspace = await database.createWorkspace();
  const other = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);
  const { source: copy } = await other.importSession(conversation);

  await workspace.remove(source);

  expect(await other.readRecord(`${copy.id}.R1`)).toMatchObject(request);
});

test("removal accepts spaces around the Workspace name", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);

  expect(await workspace.remove(source, { type: "name", name: ` ${workspace.name} ` })).toBe(true);
});

test("a Source stays if its Workspace's name belongs to another Workspace since the review", async () => {
  const workspace = await database.createWorkspace();
  const other = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);

  await expect(workspace.remove(source, { type: "name", name: other.name })).rejects.toMatchObject({
    _tag: "StaleRemoval",
  });

  expect(await workspace.listSources()).toEqual([source]);
});

test("a Source stays if its project was linked to another Workspace since the review", async () => {
  const workspace = await database.createWorkspace();
  const other = await database.createWorkspace();
  const projectKey = randomUUID();
  await workspace.linkProject(projectKey);
  const { source } = await workspace.importSession(conversation);

  await other.linkProject(projectKey);

  await expect(workspace.remove(source, { type: "project", projectKey })).rejects.toMatchObject({
    _tag: "StaleRemoval",
  });
  expect(await workspace.listSources()).toEqual([source]);
});

test("permission to read Sources doesn't allow removing them", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);
  const reading = developer.authorize("sources.read", workspace.id);

  await expect(
    database.run(
      // @ts-expect-error Reading a Source does not authorize removal.
      removeSource(reading, source.id, {
        selection: { type: "name", name: workspace.name },
        recordCount: 2,
      }),
    ),
  ).rejects.toBeInstanceOf(PermissionRefused);

  expect(await workspace.listSources()).toEqual([source]);
});
