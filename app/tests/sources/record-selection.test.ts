import { randomUUID } from "node:crypto";
import { Schema } from "effect";
import { beforeAll, expect, test } from "vite-plus/test";
import { prepareScanner } from "@friction/ingestion/testing";
import { sessionId, transcript } from "../../testing/imports.ts";
import { openWorkspace } from "../../testing/reader.ts";
import { matchedRefs, overlappingCalls, refs, twoTurns } from "../../testing/records.ts";
import { multiServer } from "../../testing/sessions.ts";

type Workspace = Awaited<ReturnType<typeof openWorkspace>>;
let read: Workspace["readRecords"];
let refusal: Workspace["refusal"];
let chat: ReturnType<typeof twoTurns>;
let calls: ReturnType<typeof overlappingCalls>;

beforeAll(async () => {
  await prepareScanner();
  const workspace = await openWorkspace();
  read = workspace.readRecords;
  refusal = workspace.refusal;
  chat = twoTurns(
    await workspace.importSession(transcript("First", "Second").replace(sessionId, randomUUID())),
  );
  calls = overlappingCalls(await workspace.importSession(multiServer()));

  return () => workspace[Symbol.asyncDispose]();
}, 90_000);

test("browsing starts with the Source active most recently", async () => {
  const page = await read({ kinds: ["request"] });

  expect(refs(page)).toEqual([calls.request, chat.first.request, chat.second.request]);
});

test("chosen Sources come in the order given, once each", async () => {
  const chatAnswers = [chat.first.answer, chat.second.answer];

  const chatFirst = await read({ sourceIds: [chat.id, calls.id, chat.id], kinds: ["agent"] });
  const callsFirst = await read({ sourceIds: [calls.id, chat.id], kinds: ["agent"] });

  expect(refs(chatFirst)).toEqual([...chatAnswers, calls.answer]);
  expect(refs(callsFirst)).toEqual([calls.answer, ...chatAnswers]);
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

test("a tool that no Record names finds nothing and lists the tools that were recorded", async () => {
  expect(await read({ tool: "private_plans" })).toEqual({
    total: 0,
    matchCount: 0,
    nextOffset: null,
    records: [],
    knownTools: ["private_issue", "private_lookup", "private_plan"],
  });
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

const keysOfEach = (page: unknown) =>
  Schema.decodeUnknownSync(Schema.Struct({ records: Schema.Array(Schema.JsonObject) }))(
    page,
  ).records.map((record) => Object.keys(record).toSorted((a, b) => a.localeCompare(b)));

test("a compact Record leaves out what its ref says and when it happened", async () => {
  const { issue } = calls;
  const call = ["content", "kind", "ref", "server", "status", "tool", "turn"];

  const page = await read({ refs: [issue.action, issue.feedback], view: "compact" });

  expect(keysOfEach(page)).toEqual([call, call]);
  expect(page).toMatchObject({
    records: [
      { ref: issue.action, kind: "action", turn: 1, server: "github", tool: "private_issue" },
      { ref: issue.feedback, kind: "feedback", status: "completed" },
    ],
  });
});

test("a compact Record names its counterpart only when that isn't the Record beside it", async () => {
  const { failedPlan, issue } = calls;

  const page = await read({
    sourceIds: [calls.id],
    positions: { from: 2, to: 5 },
    view: "compact",
  });

  expect(page).toMatchObject({
    records: [
      { ref: failedPlan.action, counterpartRef: failedPlan.feedback },
      { ref: issue.action },
      { ref: issue.feedback },
      { ref: failedPlan.feedback, counterpartRef: failedPlan.action },
    ],
  });
  expect(keysOfEach(page).map((keys) => keys.includes("counterpartRef"))).toEqual([
    true,
    false,
    false,
    true,
  ]);
});

test("on a compact page, halves of different calls side by side still name their counterparts", async () => {
  const { failedPlan, issue } = calls;

  const page = await read({
    sourceIds: [calls.id],
    positions: { from: 2, to: 3 },
    view: "compact",
  });

  expect(page).toMatchObject({
    records: [
      { ref: failedPlan.action, counterpartRef: failedPlan.feedback },
      { ref: issue.action, counterpartRef: issue.feedback },
    ],
  });
});

test("a compact page marks the Records added as context, not the matches", async () => {
  const page = await read({
    tool: "private_issue",
    kinds: ["feedback"],
    context: "interaction",
    view: "compact",
  });

  expect(page).toMatchObject({
    matchCount: 1,
    records: [{ ref: calls.issue.action, matched: false }, { ref: calls.issue.feedback }],
  });
  expect(keysOfEach(page)[1]).not.toContain("matched");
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

test("citations can't be combined with filters", async () => {
  const citation = { refs: [calls.request] };
  const advice = /Use refs separately/;

  expect(await refusal({ ...citation, sourceIds: [calls.id] })).toMatch(advice);
  expect(await refusal({ ...citation, tool: "test" })).toMatch(advice);
  expect(await refusal({ ...citation, status: "failed" })).toMatch(advice);
  expect(await refusal({ ...citation, search: "private" })).toMatch(advice);
  expect(await refusal({ ...citation, kinds: ["request"] })).toMatch(advice);
});

test("a citation needs a Source ID and a position from 1", async () => {
  const advice = /including the Source ID and .R position/;

  expect(await refusal({ refs: ["missing"] })).toMatch(advice);
  for (const ending of ["", ".R0", ".R01", ".R1suffix", ".R99999999999999999999999"])
    expect(await refusal({ refs: [calls.id + ending] })).toMatch(advice);
});

test("a range can't end before it starts", async () => {
  const advice = /at or before its end/;

  expect(await refusal({ turns: { from: 3, to: 1 } })).toMatch(advice);
  expect(await refusal({ positions: { from: 2, to: 1 } })).toMatch(advice);
});

test("an unavailable Source refuses the whole read", async () => {
  const unavailable = `src_${randomUUID()}`;

  expect(await refusal({ sourceIds: [calls.id, unavailable] })).toMatch(/Sources are unavailable/);
});

test("text that could not be a Source ID is an unavailable Source", async () => {
  expect(await refusal({ sourceIds: [calls.id, "elsewhere"] })).toMatch(/Sources are unavailable/);
});

test("continuing within content needs one citation in full view", async () => {
  const citation = { refs: [calls.request] };
  const advice = /a single ref in full view/;

  expect(await refusal({ contentOffset: 1 })).toMatch(advice);
  expect(await refusal({ ...citation, view: "overview", contentOffset: 1 })).toMatch(advice);
  expect(await refusal({ ...citation, view: "compact", contentOffset: 1 })).toMatch(advice);
});

test("content can't continue past its end, even when the page skips the Record", async () => {
  const pastTheEnd = { refs: [calls.request], contentOffset: 100 };
  const advice = /within the retained content/;

  expect(await refusal(pastTheEnd)).toMatch(advice);
  expect(await refusal({ ...pastTheEnd, offset: 1 })).toMatch(advice);
});

test("a refusal is its advice in plain text, ready to act on", async () => {
  expect(await refusal({ refs: ["missing"] })).toBe(
    "Use the whole Record ref, including the Source ID and .R position.",
  );
});

test("a refusal doesn't quote saved content", async () => {
  const pastTheEnd = { refs: [calls.request], contentOffset: 100 };
  const unavailable = { sourceIds: [calls.id, `src_${randomUUID()}`] };

  expect(await refusal(pastTheEnd)).not.toContain("private task");
  expect(await refusal(unavailable)).not.toContain("private task");
});
