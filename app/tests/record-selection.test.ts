import { randomUUID } from "node:crypto";
import { Schema } from "effect";
import { beforeAll, expect, test } from "vite-plus/test";
import { prepareScanner } from "@friction/ingestion/testing";
import { sessionId, transcript } from "../testing/imports.ts";
import { openWorkspace } from "../testing/reader.ts";
import { multiServer } from "../testing/sessions.ts";

// These tests only read, so they share a Workspace. Starting one for each would take over a second.
let read: Awaited<ReturnType<typeof openWorkspace>>["readRecords"];
let chat: ReturnType<typeof twoTurns>;
let calls: ReturnType<typeof overlappingCalls>;

beforeAll(async () => {
  await prepareScanner();
  const workspace = await openWorkspace();
  read = workspace.readRecords;
  chat = twoTurns(
    await workspace.importSession(transcript("First", "Second").replace(sessionId, randomUUID())),
  );
  calls = overlappingCalls(await workspace.importSession(multiServer()));

  return () => workspace[Symbol.asyncDispose]();
}, 90_000);

const refsIn = Schema.decodeUnknownSync(
  Schema.Struct({
    records: Schema.Array(
      Schema.Struct({ ref: Schema.String, matched: Schema.optionalKey(Schema.Boolean) }),
    ),
  }),
);

const refs = (page: unknown) => refsIn(page).records.map(({ ref }) => ref);

const matchedRefs = (page: unknown) =>
  refsIn(page)
    .records.filter(({ matched }) => matched)
    .map(({ ref }) => ref);

/** Names the Records of `multiServer()`, whose first two calls overlap. */
function overlappingCalls(id: string) {
  const ref = (position: number) => id + ".R" + position;
  return {
    id,
    request: ref(1),
    failedPlan: { action: ref(2), feedback: ref(5) },
    issue: { action: ref(3), feedback: ref(4) },
    plan: { action: ref(6), feedback: ref(7) },
    lookup: { action: ref(8), feedback: ref(9) },
    answer: ref(10),
    missing: ref(42),
  };
}

/** Names the Records of a conversation of two turns, without calls. */
function twoTurns(id: string) {
  const ref = (position: number) => id + ".R" + position;
  return {
    id,
    first: { request: ref(1), answer: ref(2) },
    second: { request: ref(3), answer: ref(4) },
  };
}

test("browsing starts with the Source active most recently", async () => {
  const page = await read({ kinds: ["request"] });

  expect(refs(page)).toEqual([calls.request, chat.first.request, chat.second.request]);
});

test("chosen Sources come in the order given, once each", async () => {
  const page = await read({ sourceIds: [chat.id, calls.id, chat.id], kinds: ["agent"] });

  expect(refs(page)).toEqual([chat.first.answer, chat.second.answer, calls.answer]);
});

test("a turn range leaves out other turns", async () => {
  const page = await read({ sourceIds: [chat.id], turns: { from: 1, to: 1 } });

  expect(refs(page)).toEqual([chat.first.request, chat.first.answer]);
});

test("a position range includes both ends", async () => {
  const page = await read({ sourceIds: [calls.id], positions: { from: 2, to: 5 } });

  expect(refs(page)).toEqual([
    calls.failedPlan.action,
    calls.issue.action,
    calls.issue.feedback,
    calls.failedPlan.feedback,
  ]);
});

test("a tool filter finds both the Action and the Feedback of each call", async () => {
  const page = await read({ tool: "private_plan" });

  expect(refs(page)).toEqual([
    calls.failedPlan.action,
    calls.failedPlan.feedback,
    calls.plan.action,
    calls.plan.feedback,
  ]);
});

test("a status filter finds both the Action and the Feedback of each call", async () => {
  expect(refs(await read({ status: "failed" }))).toEqual([
    calls.failedPlan.action,
    calls.failedPlan.feedback,
  ]);
  expect(refs(await read({ status: "completed", tool: "private_plan" }))).toEqual([
    calls.plan.action,
    calls.plan.feedback,
  ]);
});

test("a Record must pass every filter", async () => {
  const githubFeedback = await read({ server: "github", kinds: ["feedback"] });
  const lookupOnAnotherServer = await read({ server: "github", tool: "private_lookup" });

  expect(refs(githubFeedback)).toEqual([calls.issue.feedback]);
  expect(lookupOnAnotherServer).toMatchObject({ matchCount: 0, total: 0, records: [] });
});

test("the Action and Feedback of overlapping calls cite each other", async () => {
  const { failedPlan, issue } = calls;
  const plan = { server: "harbor", tool: "private_plan", status: "failed" };
  const github = { server: "github", tool: "private_issue", status: "completed" };

  const page = await read({ sourceIds: [calls.id], positions: { from: 2, to: 5 } });

  expect(page).toMatchObject({
    records: [
      { ...plan, kind: "action", counterpartRef: failedPlan.feedback },
      { ...github, kind: "action", counterpartRef: issue.feedback },
      { ...github, kind: "feedback", counterpartRef: issue.action },
      { ...plan, kind: "feedback", counterpartRef: failedPlan.action },
    ],
  });
});

test("interaction context adds the other half of each matching call", async () => {
  const { failedPlan, plan } = calls;

  const page = await read({
    tool: "private_plan",
    kinds: ["feedback"],
    context: "interaction",
  });

  expect(refs(page)).toEqual([failedPlan.action, failedPlan.feedback, plan.action, plan.feedback]);
  expect(matchedRefs(page)).toEqual([failedPlan.feedback, plan.feedback]);
  expect(page).toMatchObject({ matchCount: 2, total: 4 });
});

test("turn context adds the rest of the matching turn", async () => {
  const page = await read({ server: "github", kinds: ["feedback"], context: "turn" });

  expect(matchedRefs(page)).toEqual([calls.issue.feedback]);
  expect(page).toMatchObject({ matchCount: 1, total: 10 });
});

test("citations open in the order given, once each", async () => {
  const { failedPlan, plan } = calls;

  const page = await read({ refs: [plan.feedback, failedPlan.action, plan.feedback] });

  expect(refs(page)).toEqual([plan.feedback, failedPlan.action]);
  expect(page).toMatchObject({ matchCount: 2, total: 2 });
});

test("a citation opened alone still names its call and counterpart", async () => {
  const { failedPlan, plan } = calls;

  expect(await read({ refs: [plan.feedback] })).toMatchObject({
    records: [{ server: "harbor", tool: "private_plan", counterpartRef: plan.action }],
  });
  expect(await read({ refs: [failedPlan.action] })).toMatchObject({
    records: [{ status: "failed", counterpartRef: failedPlan.feedback }],
  });
});

test("interaction context keeps cited calls together, in the order first cited", async () => {
  const { failedPlan, plan } = calls;

  const page = await read({
    refs: [plan.feedback, failedPlan.feedback, plan.action],
    context: "interaction",
  });

  expect(refs(page)).toEqual([plan.action, plan.feedback, failedPlan.action, failedPlan.feedback]);
  expect(matchedRefs(page)).toEqual([plan.action, plan.feedback, failedPlan.feedback]);
  expect(page).toMatchObject({ matchCount: 3, total: 4 });
});

test("a missing citation keeps its place between the others", async () => {
  const page = await read({ refs: [calls.answer, calls.missing, calls.request] });

  expect(page).toMatchObject({
    matchCount: 2,
    total: 3,
    records: [
      { ref: calls.answer },
      { ref: calls.missing, unavailable: true },
      { ref: calls.request },
    ],
  });
});

test("an offset continues through a cited turn to the next citation", async () => {
  const { failedPlan, lookup, answer, missing } = calls;

  const page = await read({
    refs: [failedPlan.feedback, missing, failedPlan.action],
    context: "turn",
    offset: 8,
  });

  expect(refs(page)).toEqual([lookup.feedback, answer, missing]);
  expect(matchedRefs(page)).toEqual([]);
  expect(page).toMatchObject({ matchCount: 2, total: 11, nextOffset: null });
});
