import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { developer } from "@friction/access/testing";
import { removeSource } from "@friction/sources";
import type { RedactedRecord } from "@friction/sources/core";
import { importSource, listSources, readSource } from "@friction/sources/testing";
import { Effect } from "effect";
import { beforeAll, expect, test } from "vite-plus/test";
import { run } from "../testing/database.ts";
import { sessionId } from "../testing/imports.ts";
import {
  answer,
  followUp,
  lookup,
  lookupResult,
  openDatabase,
  request,
  session,
  versions,
} from "../testing/sources.ts";
import { createWorkspace } from "../testing/workspaces.ts";

let database: Awaited<ReturnType<typeof openDatabase>>;

beforeAll(async () => {
  database = await openDatabase();

  return () => database[Symbol.asyncDispose]();
}, 30_000);

const conversation = session(request, answer);
const continued = session(request, answer, followUp);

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
      const { id } = yield* createWorkspace("Harbor");
      const { source } = yield* importSource(id, conversation);
      return { workspaceId: id, saved: source };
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

test("importing the same session again changes nothing, even with newer versions", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);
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

  const imports = await Promise.all([
    workspace.importSession(conversation),
    workspace.importSession({ ...conversation, externalId: sessionId.toUpperCase() }),
  ]);

  expect(imports.map(({ outcome }) => outcome).toSorted()).toEqual(["created", "duplicate"]);
  expect(await workspace.listSources()).toEqual([imports[0].source]);
  expect(imports[1].source).toEqual(imports[0].source);
});

test("only one of two different continuations is saved", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);
  const continueWith = async (text: string) => {
    const { outcome } = await workspace.importSession(
      session(request, answer, { ...followUp, text }),
    );
    return { text, outcome };
  };

  const continuations = await Promise.all([continueWith("One"), continueWith("Two")]);

  expect(continuations.map(({ outcome }) => outcome).toSorted()).toEqual(["appended", "conflict"]);
  const winner = continuations.find(({ outcome }) => outcome === "appended");
  const saved = await workspace.readSource(source.id);
  expect(saved?.records).toHaveLength(3);
  expect(saved?.records[2]).toMatchObject({ text: winner?.text });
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
  ).rejects.toBe("A Record is too large to read back safely.");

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

  await expect(workspace.importSession(session(...records))).rejects.toBe(
    "Invalid redacted Source.",
  );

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

test("a Source can't be read or removed through another Workspace", async () => {
  const workspace = await database.createWorkspace();
  const other = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);

  expect(await other.readSource(source.id)).toBeUndefined();
  expect(await other.readRecord(`${source.id}.R1`)).toBeUndefined();
  expect(await other.remove(source)).toBe(false);

  expect(await workspace.listSources()).toEqual([source]);
});

test("a citation opens its Record", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);
  const ref = `${source.id}.R2`;

  expect(await workspace.readRecord(ref)).toEqual({
    ...answer,
    ...versions,
    sourceId: source.id,
    position: 2,
    ref,
  });
});

test.for([".R0", ".R01", ".R3", ".R1suffix", ".R99999999999999999999999", ""])(
  "a citation ending in %j opens nothing",
  async (ending) => {
    const workspace = await database.createWorkspace();
    const { source } = await workspace.importSession(conversation);

    expect(await workspace.readRecord(source.id + ending)).toBeUndefined();
  },
);

test("removing a Source retires its citations, even when the session is imported again", async () => {
  const workspace = await database.createWorkspace();
  const { source: removed } = await workspace.importSession(conversation);

  expect(await workspace.remove(removed)).toBe(true);
  expect(await workspace.listSources()).toEqual([]);
  const { source: replacement } = await workspace.importSession(conversation);

  expect(replacement.id).not.toBe(removed.id);
  expect(await workspace.readRecord(`${removed.id}.R1`)).toBeUndefined();
});

test("removing a Source leaves copies in other Workspaces", async () => {
  const workspace = await database.createWorkspace();
  const other = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);
  const { source: copy } = await other.importSession(conversation);

  await workspace.remove(source);

  expect(await other.readRecord(`${copy.id}.R1`)).toMatchObject(request);
});

test("a Source can only be removed once", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);
  await workspace.remove(source);

  expect(await workspace.remove(source)).toBe(false);
});

test("removal accepts spaces around the Workspace name", async () => {
  const workspace = await database.createWorkspace();
  const { source } = await workspace.importSession(conversation);

  expect(await workspace.remove(source, { type: "name", name: ` ${workspace.name} ` })).toBe(true);
});

test("a Source stays if the Workspace or its Records changed since the review", async () => {
  const workspace = await database.createWorkspace();
  const other = await database.createWorkspace();
  const { source: reviewed } = await workspace.importSession(conversation);

  await expect(workspace.remove(reviewed, { type: "name", name: other.name })).rejects.toMatch(
    /changed/,
  );
  const { source: grown } = await workspace.importSession(continued);
  await expect(workspace.remove(reviewed)).rejects.toMatch(/changed/);

  expect(await workspace.listSources()).toEqual([grown]);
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
  ).rejects.toMatch(/authorization/i);

  expect(await workspace.listSources()).toEqual([source]);
});
