import { expect, test } from "vite-plus/test";
import { projectCodexSource } from "../operations/codex/index.ts";
import {
  abort,
  call,
  event,
  finish,
  found,
  header,
  item,
  message,
  request,
  sessionId,
  transcript,
} from "../testing/codex-session.ts";

const read = (jsonl: string) => projectCodexSource(jsonl, async () => []);
const readRecords = async (...events: unknown[]) =>
  (await read(transcript(...events))).source.records;

test("Records keep the turn and line they came from", async () => {
  const { source, completedTurns } = await read(
    transcript(
      event("a", "task_started"),
      request("a", "Plan a cycle"),
      message("a", "Checking capacity", "commentary"),
      message("a", "Here's the plan", "final_answer"),
      finish("a", "Here's the plan"),
      request("b", "Change the dates"),
      finish("b", "Done"),
    ),
  );

  expect(source).toMatchObject({ type: "codex", externalId: sessionId });
  expect(completedTurns).toBe(2);
  expect(source.records).toEqual([
    { kind: "request", turn: 1, line: 3, text: "Plan a cycle" },
    { kind: "agent", turn: 1, line: 4, phase: "intermediate", text: "Checking capacity" },
    { kind: "agent", turn: 1, line: 5, phase: "final", text: "Here's the plan" },
    { kind: "request", turn: 2, line: 7, text: "Change the dates" },
    { kind: "agent", turn: 2, line: 8, phase: "final", text: "Done" },
  ]);
});

test("reasoning, shell commands and session settings are left out", async () => {
  const settings = { ...header.payload, cwd: "private-path", base_instructions: "private-text" };
  const [, ...events] = transcript(
    request("a", "Plan a cycle"),
    item("a", { type: "Reasoning", text: "private-thought" }),
    item("a", { type: "CommandExecution", command: "private-command" }),
    { type: "response_item", payload: { text: "private-response" } },
    finish("a", "Done"),
  ).split("\n");

  const session = await read(
    [JSON.stringify({ ...header, payload: settings }), ...events].join("\n"),
  );

  expect(session.source.records).toHaveLength(2);
  expect(JSON.stringify(session)).not.toContain("private-");
});

test("a message without a phase is the answer if the turn ends with the same text", async () => {
  const records = await readRecords(
    request("a", "Check"),
    message("a", "All good"),
    finish("a", "All good"),
  );

  expect(records.slice(1)).toMatchObject([{ line: 3, phase: "final", text: "All good" }]);
});

test("a message in several parts still matches the answer", async () => {
  const parts = ["Task ", "complete"].map((text) => ({ type: "Text", text }));

  const records = await readRecords(
    request("a", "Check"),
    item("a", { type: "AgentMessage", content: parts }),
    finish("a", "Task complete"),
  );

  expect(records.slice(1)).toMatchObject([{ line: 3, phase: "final", text: "Task complete" }]);
});

test.for([
  { name: "has no phase", phase: undefined },
  { name: "is commentary", phase: "commentary" },
] as const)(
  "messages that only look the same once masked stay separate when the first $name",
  async ({ phase }) => {
    const records = await readRecords(
      request("a", "Check"),
      message("a", "A@domain.test", phase),
      finish("a", "B@domain.test"),
    );

    expect(records.slice(1)).toMatchObject([
      { line: 3, phase: "intermediate", text: "[REDACTED]" },
      { line: 4, phase: "final", text: "[REDACTED]" },
    ]);
  },
);

test("an earlier message doesn't stand in for the answer once the agent has said more", async () => {
  const records = await readRecords(
    request("a", "Check"),
    message("a", "All good"),
    message("a", "One more look", "commentary"),
    finish("a", "All good"),
  );

  expect(records.slice(1)).toMatchObject([
    { phase: "intermediate", text: "All good" },
    { phase: "intermediate", text: "One more look" },
    { phase: "final", text: "All good" },
  ]);
});

test("a turn can end without an answer", async () => {
  const records = await readRecords(request("a", "Check"), finish("a", null));

  expect(records).toMatchObject([{ kind: "request" }]);
});

const first = [request("a", "One"), finish("a", "First")];

test("an interrupted turn leaves one omission between completed turns", async () => {
  const session = await read(
    transcript(
      ...first,
      request("b", "private-aborted"),
      abort("b"),
      request("c", "Three"),
      finish("c", "Third"),
    ),
  );

  expect(session).toMatchObject({ completedTurns: 2, omittedTurns: [2], pendingTurns: [] });
  expect(session.source.records).toMatchObject([
    { turn: 1, kind: "request" },
    { turn: 1, kind: "agent" },
    { turn: 2, kind: "omission", line: 4, reason: "interrupted" },
    { turn: 3, kind: "request" },
    { turn: 3, kind: "agent" },
  ]);
  expect(JSON.stringify(session)).not.toContain("private-");
});

test("an unfinished turn at the end waits for a later import", async () => {
  const events = [...first, request("b", "private-unfinished")];

  const initial = await read(transcript(...events));
  const continued = await read(transcript(...events, finish("b", "Second")));

  expect(initial).toMatchObject({ completedTurns: 1, omittedTurns: [], pendingTurns: [2] });
  expect(JSON.stringify(initial)).not.toContain("private-");
  expect(continued).toMatchObject({ completedTurns: 2, pendingTurns: [] });
  expect(continued.source.records.slice(0, 2)).toEqual(initial.source.records);
});

test("an interrupted turn stays unfinished even if Codex later writes an answer", async () => {
  const session = await read(
    transcript(...first, request("b", "Two"), abort("b"), finish("b", "Second")),
  );

  expect(session).toMatchObject({ completedTurns: 1, pendingTurns: [2] });
});

test("a call that never completed leaves its whole turn unfinished", async () => {
  const started = event("b", "item_started", { item: { type: "McpToolCall", id: "find" } });

  const session = await read(
    transcript(...first, request("b", "Two"), started, finish("b", "Second")),
  );

  expect(session).toMatchObject({ completedTurns: 1, pendingTurns: [2] });
  expect(session.source.records).toHaveLength(2);
});

const compaction = { type: "ContextCompaction", id: "compact" };

test("compaction on its own adds no Records, but later turns keep their numbers", async () => {
  const session = await read(
    transcript(
      ...first,
      item("b", compaction),
      finish("b", null),
      request("c", "Three"),
      finish("c", "Third"),
    ),
  );

  expect(session).toMatchObject({ completedTurns: 2, omittedTurns: [], pendingTurns: [] });
  expect(session.source.records.map(({ turn }) => turn)).toEqual([1, 1, 3, 3]);
});

test("compaction during a turn keeps the conversation around it", async () => {
  const records = await readRecords(
    request("a", "One"),
    item("a", compaction),
    finish("a", "First"),
  );

  expect(records).toMatchObject([{ text: "One" }, { text: "First" }]);
});

test("compaction after an interrupted turn doesn't settle that turn", async () => {
  const session = await read(
    transcript(...first, abort("b"), item("c", compaction), finish("c", null)),
  );

  expect(session).toMatchObject({ omittedTurns: [], pendingTurns: [2] });
});

test("a session without a completed turn can't be imported", async () => {
  await expect(read(transcript(request("a", "One")))).rejects.toThrow(
    "No completed conversation turns to import.",
  );
});

const privateCall = call("private-tool", found);
const otherSession = "0ea2a176-c725-43fc-9d79-eab51264b183";

test.for([
  { problem: "a second header", entry: header },
  {
    problem: "an event from another session",
    entry: event("a", "task_started", { thread_id: otherSession }),
  },
  {
    problem: "a message without content blocks",
    entry: item("a", { type: "UserMessage", content: "private-request" }),
  },
  {
    problem: "a call without arguments",
    entry: item("a", { ...privateCall, arguments: undefined }),
  },
  { problem: "a call without a result", entry: item("a", { ...privateCall, result: null }) },
  {
    problem: "a result with only metadata",
    entry: item("a", { ...privateCall, result: { _meta: { token: "private-token" } } }),
  },
  { problem: "a completed turn without a conversation", entry: finish("a", null) },
])("$problem is refused by line, without quoting it", async ({ entry }) => {
  await expect(read(transcript(entry))).rejects.toThrow(
    /^Invalid or unsupported Codex session at line 2\.$/,
  );
});

test("an event after its turn has ended is refused", async () => {
  const events = [request("a", "One"), finish("a", "First"), request("a", "Again")];

  await expect(read(transcript(...events))).rejects.toThrow(/at line 4\.$/);
});

test("a line that isn't JSON is refused without quoting it", async () => {
  await expect(read(transcript() + "private-text")).rejects.toThrow(
    /^Invalid or unsupported Codex session at line 2\.$/,
  );
});

test("a session has to start with its header", async () => {
  await expect(read(JSON.stringify(request("a", "One")))).rejects.toThrow(/at line 1\.$/);
});
