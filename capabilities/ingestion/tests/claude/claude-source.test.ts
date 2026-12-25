import { expect, test } from "vite-plus/test";
import {
  answer,
  block,
  call,
  injected,
  interruption,
  readRecords,
  readSession,
  request,
  result,
  say,
  sessionId,
} from "../../testing/claude-session.ts";

const first = [request("a", "One"), answer("m1", "First")];

test("Records keep the turn and line they came from", async () => {
  const { source, completedTurns } = await readSession(
    { type: "mode", mode: "normal" },
    request("a", "Plan a cycle"),
    say("m1", "Checking capacity"),
    call("m1", "t1", "Bash", { command: "ls" }),
    result("a", "t1", "private-output"),
    answer("m2", "Here's the plan"),
    request("b", "Change the dates"),
    answer("m3", "Done"),
  );

  expect(source).toMatchObject({ type: "claude", externalId: sessionId });
  expect(completedTurns).toBe(2);
  expect(source.records).toEqual([
    { kind: "request", turn: 1, line: 2, text: "Plan a cycle" },
    { kind: "agent", turn: 1, line: 3, phase: "intermediate", text: "Checking capacity" },
    { kind: "agent", turn: 1, line: 6, phase: "final", text: "Here's the plan" },
    { kind: "request", turn: 2, line: 7, text: "Change the dates" },
    { kind: "agent", turn: 2, line: 8, phase: "final", text: "Done" },
  ]);
});

test("Records have the time Claude Code wrote them", async () => {
  const records = await readRecords(
    { ...request("a", "One"), timestamp: "2026-12-25T11:00:00+01:00" },
    answer("m1", "First"),
  );

  expect(records[0]).toMatchObject({ timestamp: "2026-12-25T10:00:00.000Z" });
  expect(records[1]).not.toHaveProperty("timestamp");
});

test("thinking, built-in tools and subagents are left out", async () => {
  const session = await readSession(
    request("a", "Plan a cycle"),
    block("m1", "tool_use", { type: "thinking", thinking: "private-thought" }),
    call("m1", "t1", "Bash", { command: "private-command" }),
    result("a", "t1", "private-output"),
    { ...request("a", "private-task"), isSidechain: true },
    { ...answer("m9", "private-report"), isSidechain: true },
    answer("m2", "Done"),
  );

  expect(session.source.records).toHaveLength(2);
  expect(JSON.stringify(session)).not.toContain("private-");
});

test("an image in a request leaves a note in its place", async () => {
  const image = { type: "image", source: { type: "base64", data: "private-image" } };

  const [record] = await readRecords(
    request("a", [{ type: "text", text: "Match this" }, image]),
    answer("m1", "Done"),
  );

  expect(record).toMatchObject({ text: "Match this\n[non-text content omitted]" });
});

const sent = (prompt: string, fields: object) => ({
  type: "attachment",
  attachment: { type: "queued_command", commandMode: "prompt", prompt, ...fields },
});

test("a message sent while the agent works belongs to the same turn", async () => {
  const records = await readRecords(
    request("a", "Plan a cycle"),
    say("m1", "Checking"),
    sent("Skip Friday", { origin: { kind: "human" } }),
    sent("private-notification", { origin: { kind: "task-notification" } }),
    sent("private-notification", { commandMode: "task-notification" }),
    { type: "attachment", attachment: { type: "date", date: "2026-12-25" } },
    answer("m2", "Done"),
  );

  expect(records).toMatchObject([
    { turn: 1, kind: "request", text: "Plan a cycle" },
    { turn: 1, kind: "agent" },
    { turn: 1, kind: "request", text: "Skip Friday" },
    { turn: 1, kind: "agent", phase: "final" },
  ]);
});

test("running a skill counts as a request, without the text Claude Code adds", async () => {
  const command = "<command-message>plan</command-message>\n<command-name>/plan</command-name>";

  const records = await readRecords(
    injected("a", command),
    injected("a", "private-skill", { isMeta: true }),
    answer("m1", "Planned"),
  );

  expect(records).toMatchObject([{ kind: "request", text: command }, { kind: "agent" }]);
});

test("setting a goal counts as a request, because the agent starts on it", async () => {
  const goal = "<command-name>/goal</command-name>\n<command-args>Plan a cycle</command-args>";

  const records = await readRecords(
    injected("a", goal),
    injected("a", "<local-command-stdout>Goal set</local-command-stdout>"),
    answer("m1", "Planned"),
  );

  expect(records).toMatchObject([
    { turn: 1, kind: "request", text: goal },
    { turn: 1, kind: "agent" },
  ]);
});

test.for([
  "<bash-input>private-command</bash-input>",
  "<command-name>/model</command-name>",
  "<local-command-stdout>private-output</local-command-stdout>",
  "<task-notification>private-report</task-notification>",
])("%s isn't a request", async (content) => {
  const session = await readSession(...first, injected("b", content), answer("m2", "Noted"));

  expect(session.source.records.slice(2)).toMatchObject([{ turn: 2, kind: "agent", line: 4 }]);
});

test("work that Claude Code prompts isn't part of an unanswered request", async () => {
  const session = await readSession(
    ...first,
    request("b", "private-request"),
    injected("c", "<task-notification>private-report</task-notification>"),
    answer("m2", "Noted"),
  );

  expect(session).toMatchObject({ completedTurns: 2, omittedTurns: [2] });
});

test("a request that quotes one of Claude Code's tags is still a request", async () => {
  const text = "<bash-input>ls</bash-input> What does this do?";

  expect(await readRecords(request("a", text), answer("m1", "It lists files"))).toMatchObject([
    { kind: "request", text },
    { kind: "agent" },
  ]);
});

test("a command that only Claude Code handles adds no turn", async () => {
  const session = await readSession(
    ...first,
    injected("b", "<command-name>/model</command-name>"),
    injected("b", "<local-command-stdout>Set model</local-command-stdout>"),
    request("c", "Two"),
    answer("m2", "Second"),
  );

  expect(session).toMatchObject({ completedTurns: 2, omittedTurns: [], pendingTurns: [] });
  expect(session.source.records.map(({ turn }) => turn)).toEqual([1, 1, 2, 2]);
});

test("compaction during a turn keeps the conversation around it", async () => {
  const records = await readRecords(
    request("a", "One"),
    say("m1", "Checking"),
    { type: "system", subtype: "compact_boundary", content: "Conversation compacted" },
    injected("z", "private-summary", { isCompactSummary: true }),
    answer("m2", "First"),
  );

  expect(records).toMatchObject([
    { turn: 1, text: "One" },
    { turn: 1, text: "Checking" },
    { turn: 1, text: "First" },
  ]);
});

test("a turn isn't over when the last response has only thinking", async () => {
  const thought = block("m1", "end_turn", { type: "thinking", thinking: "private-thought" });
  const nudge = injected("a", "private-nudge", { isMeta: true });

  const early = await readSession(...first, request("b", "Two"), thought);
  const later = await readRecords(request("a", "One"), thought, nudge, answer("m2", "First"));

  expect(early).toMatchObject({ completedTurns: 1, pendingTurns: [2] });
  expect(later).toMatchObject([{ kind: "request" }, { kind: "agent", phase: "final" }]);
});

test("an answer in several blocks is one answer", async () => {
  const records = await readRecords(
    request("a", "One"),
    answer("m1", "Part one"),
    answer("m1", "Part two"),
  );

  expect(records.slice(1)).toMatchObject([
    { turn: 1, phase: "final", text: "Part one" },
    { turn: 1, phase: "final", text: "Part two" },
  ]);
});

test("work that continues after an answer is a new turn, so a saved turn never changes", async () => {
  const continued = [
    injected("a", "private-hook", { isMeta: true }),
    call("m2", "t1", "mcp__harbor__check"),
    result("a", "t1", "Checked"),
  ];

  const early = await readSession(...first, ...continued);
  const later = await readSession(...first, ...continued, answer("m3", "Checked it"));

  expect(early).toMatchObject({ completedTurns: 1, pendingTurns: [2] });
  expect(later.source.records.slice(0, 2)).toEqual(early.source.records);
  expect(later.source.records.slice(2)).toMatchObject([
    { turn: 2, kind: "action" },
    { turn: 2, kind: "feedback" },
    { turn: 2, kind: "agent" },
  ]);
});

test("a rewound turn stays where it happened", async () => {
  const session = await readSession(
    { ...request("a", "One"), uuid: "1", parentUuid: null },
    { ...answer("m1", "First"), uuid: "2", parentUuid: "1" },
    { ...request("b", "One again"), uuid: "3", parentUuid: null },
    { ...answer("m2", "Second"), uuid: "4", parentUuid: "3" },
  );

  expect(session.source.records).toMatchObject([
    { turn: 1, text: "One" },
    { turn: 1, text: "First" },
    { turn: 2, text: "One again" },
    { turn: 2, text: "Second" },
  ]);
});

test.for([
  { name: "the developer interrupted", ending: [interruption("b")] },
  { name: "ended without an answer", ending: [] },
  {
    name: "ended with an API error",
    ending: [{ ...answer("m8", "private-error"), isApiErrorMessage: true }],
  },
  { name: "ended during a call", ending: [call("m8", "t8", "mcp__harbor__private-tool")] },
])("a turn that $name leaves one omission between completed turns", async ({ ending }) => {
  const session = await readSession(
    ...first,
    request("b", "private-request"),
    say("m2", "private-progress"),
    ...ending,
    request("c", "Three"),
    answer("m3", "Third"),
  );

  expect(session).toMatchObject({ completedTurns: 2, omittedTurns: [2], pendingTurns: [] });
  expect(session.source.records).toMatchObject([
    { turn: 1 },
    { turn: 1 },
    { turn: 2, kind: "omission", line: 3, reason: "interrupted" },
    { turn: 3 },
    { turn: 3 },
  ]);
  expect(JSON.stringify(session)).not.toContain("private-");
});

test("an unfinished turn at the end waits for a later import", async () => {
  const entries = [...first, request("b", "private-unfinished")];

  const initial = await readSession(...entries);
  const continued = await readSession(...entries, answer("m2", "Second"));

  expect(initial).toMatchObject({ completedTurns: 1, omittedTurns: [], pendingTurns: [2] });
  expect(JSON.stringify(initial)).not.toContain("private-");
  expect(continued).toMatchObject({ completedTurns: 2, pendingTurns: [] });
  expect(continued.source.records.slice(0, 2)).toEqual(initial.source.records);
});

test("a waiting message sent after an interruption starts a new turn", async () => {
  const session = await readSession(
    ...first,
    request("b", "private-request"),
    interruption("b"),
    sent("Three", { origin: { kind: "human" } }),
    answer("m3", "Third"),
  );

  expect(session).toMatchObject({ completedTurns: 2, omittedTurns: [2] });
  expect(session.source.records.slice(3)).toMatchObject([
    { turn: 3, text: "Three" },
    { turn: 3, text: "Third" },
  ]);
});

// Claude Code writes this reply itself, without asking the model.
const filler = {
  type: "assistant",
  message: {
    id: "filler",
    model: "<synthetic>",
    stop_reason: "stop_sequence",
    content: [{ type: "text", text: "No response requested." }],
  },
};

test("resuming after an interruption adds no turn", async () => {
  const session = await readSession(
    ...first,
    request("b", "private-request"),
    interruption("b"),
    filler,
    request("c", "Three"),
    answer("m3", "Third"),
  );

  expect(session).toMatchObject({ completedTurns: 2, omittedTurns: [2] });
  expect(JSON.stringify(session)).not.toContain("No response requested");
});

test("the rest of an interrupted response adds no turn", async () => {
  const session = await readSession(
    ...first,
    request("b", "private-request"),
    say("m2", "private-progress"),
    interruption("b"),
    call("m2", "t1", "mcp__harbor__private-tool"),
    request("c", "Three"),
    answer("m3", "Third"),
  );

  expect(session).toMatchObject({ completedTurns: 2, omittedTurns: [2] });
});

test("an interruption after the answer keeps the turn", async () => {
  expect(await readSession(...first, interruption("a"))).toMatchObject({
    completedTurns: 1,
    omittedTurns: [],
  });
});

test("an interruption before any turn changes nothing", async () => {
  expect(await readSession(interruption("z"), ...first)).toMatchObject({
    completedTurns: 1,
    omittedTurns: [],
  });
});

test("a built-in tool after an answer starts a new turn too", async () => {
  const session = await readSession(...first, call("m2", "t1", "Bash"));

  expect(session).toMatchObject({ completedTurns: 1, pendingTurns: [2] });
});

test("text Claude Code adds during a turn doesn't end it", async () => {
  const session = await readSession(
    request("a", "One"),
    say("m1", "Checking"),
    injected("a", "<local-command-stdout>private-output</local-command-stdout>"),
    answer("m2", "First"),
  );

  expect(session).toMatchObject({ completedTurns: 1, omittedTurns: [], pendingTurns: [] });
});

test("requests without a prompt ID start their own turns", async () => {
  const session = await readSession(
    { ...request("", "private-request"), promptId: undefined },
    { ...request("", "Two"), promptId: undefined },
    answer("m1", "Second"),
  );

  expect(session).toMatchObject({ completedTurns: 1, omittedTurns: [1] });
});

test("entries that name no session belong to the one in the file", async () => {
  const session = await readSession({ type: "summary", sessionId: undefined }, ...first);

  expect(session.completedTurns).toBe(1);
});

test("a blank reply adds no Record", async () => {
  const records = await readRecords(request("a", "One"), say("m1", "\n\n"), answer("m2", "First"));

  expect(records).toMatchObject([{ text: "One" }, { text: "First" }]);
});
