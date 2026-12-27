import { randomUUID } from "node:crypto";
import { developer } from "@friction/access/testing";
import { missingSources, readRecordsAt, sourceSummaries, sourceTimeline } from "@friction/sources";
import type { SourceId } from "@friction/sources/core";
import { beforeAll, expect, test } from "vite-plus/test";
import {
  answer,
  lookup,
  lookupResult,
  openDatabase,
  request,
  session,
} from "../../testing/sources.ts";

let database: Awaited<ReturnType<typeof openDatabase>>;

beforeAll(async () => {
  database = await openDatabase();
  return () => database[Symbol.asyncDispose]();
}, 60_000);

const started = "2026-12-20T09:00:00.000Z";
const refusal = {
  ...lookupResult,
  status: "failed",
  payloadJson: '{"isError":true,"content":[{"type":"text","text":"No such issue."}]}',
} as const;

async function openWorkspace() {
  const { id, importSession } = await database.createWorkspace();
  const read = () => developer.authorize("sources.read", id);
  return {
    importSession,
    summaries: (ids?: readonly SourceId[]) =>
      database.run(sourceSummaries(developer.authorize("sources.list", id), ids)),
    missing: (ids: readonly SourceId[]) =>
      database.run(missingSources(developer.authorize("sources.list", id), ids)),
    timeline: (source: SourceId) => database.run(sourceTimeline(read(), source)),
    records: (source: SourceId, ...positions: number[]) =>
      database.run(readRecordsAt(read(), source, positions)),
  };
}

test("a Source is recognized by its first request, its calls and when it started", async () => {
  const workspace = await openWorkspace();
  const { source } = await workspace.importSession(
    session(
      { ...request, timestamp: started, text: "  Plan the\n\ncycle  " },
      lookup,
      refusal,
      { ...lookup, server: "orbit" },
      { ...lookupResult, actionPosition: 4 },
      answer,
    ),
  );

  expect(await workspace.summaries()).toEqual([
    {
      id: source.id,
      title: "Plan the cycle",
      agent: "codex",
      records: 6,
      servers: ["harbor", "orbit"],
      calls: 2,
      failedCalls: 1,
      startedAt: started,
    },
  ]);
});

test("only the Sources that someone names are summarized", async () => {
  const [workspace, other] = [await openWorkspace(), await openWorkspace()];
  const imported = async ({ importSession }: typeof workspace) =>
    (await importSession({ ...session(request, answer), externalId: randomUUID() })).source.id;
  const [named, _unnamed] = [await imported(workspace), await imported(workspace)];
  const elsewhere = await imported(other);

  expect(await workspace.summaries([named, elsewhere])).toMatchObject([{ id: named }]);
  expect(await workspace.summaries([])).toEqual([]);
});

test("a Source of another Workspace is missing from this one", async () => {
  const [workspace, other] = [await openWorkspace(), await openWorkspace()];
  const present = (await workspace.importSession(session(request))).source.id;
  const elsewhere = (await other.importSession(session(request))).source.id;

  expect(await workspace.missing([elsewhere, present])).toEqual([elsewhere]);
});

test("a session that began with an interrupted turn is still recognized", async () => {
  const workspace = await openWorkspace();
  const { source } = await workspace.importSession(
    session({ kind: "omission", turn: 1, line: 1, reason: "interrupted" }, { ...answer, turn: 2 }),
  );

  expect(await workspace.summaries()).toMatchObject([
    { id: source.id, title: null, startedAt: null, calls: 0 },
  ]);
  expect(await workspace.timeline(source.id)).toMatchObject({
    moments: [
      { kind: "omission", position: 1 },
      { kind: "agent", position: 2 },
    ],
  });
});

test("a timeline shows why a call failed, and its Records open in full", async () => {
  const workspace = await openWorkspace();
  const { source } = await workspace.importSession(session(request, lookup, refusal, answer));

  const timeline = await workspace.timeline(source.id);

  expect(timeline).toMatchObject({ id: source.id, title: request.text, calls: 1, failedCalls: 1 });
  expect(timeline?.moments).toMatchObject([
    { kind: "request", position: 1, text: request.text },
    { kind: "call", position: 2, feedbackPosition: 3, failed: true, error: "No such issue." },
    { kind: "agent", position: 4, text: answer.text },
  ]);
  expect(await workspace.records(source.id, 3, 2, 3, 99)).toMatchObject([
    { position: 2, kind: "action", content: lookup.payloadJson },
    { position: 3, kind: "feedback", content: refusal.payloadJson },
  ]);
});

test("another Workspace sees nothing of a Source", async () => {
  const [workspace, other] = [await openWorkspace(), await openWorkspace()];
  const { source } = await workspace.importSession(session(request, answer));

  expect(await other.summaries()).toEqual([]);
  expect(await other.timeline(source.id)).toBeUndefined();
  expect(await other.records(source.id, 1)).toEqual([]);
});
