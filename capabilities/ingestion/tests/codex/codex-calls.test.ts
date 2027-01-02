import { expect, test } from "vite-plus/test";
import { readDuringTurn, readSession } from "../../testing/codex-records.ts";
import {
  call,
  event,
  finish,
  found,
  item,
  message,
  request,
  transcript,
} from "../../testing/codex-session.ts";

const at = (milliseconds: number) => new Date(milliseconds).toISOString();

test("a completed call becomes an Action and its Feedback", async () => {
  const records = await readDuringTurn(
    item("a", call("find", found), { started: 20, completed: 50 }),
  );

  const line = 3;
  expect(records).toEqual([
    {
      kind: "action",
      turn: 1,
      line,
      timestamp: at(20),
      server: "harbor",
      tool: "find",
      payloadJson: '{"query":"cycle"}',
    },
    {
      kind: "feedback",
      turn: 1,
      line,
      timestamp: at(50),
      actionPosition: 2,
      status: "completed",
      originalBytes: Buffer.byteLength(JSON.stringify(found)),
      payloadJson: JSON.stringify(found),
    },
  ]);
});

test("numbers too large for JavaScript keep every digit", async () => {
  const lookup = call("find", { structuredContent: { id: "LARGE" } });
  const jsonl = transcript(
    request("a", "Find it"),
    item("a", { ...lookup, arguments: { id: "LARGE" } }),
    finish("a", "Done"),
  ).replaceAll('"LARGE"', "9007199254740993");

  const { source } = await readSession(jsonl);

  expect(source.records.slice(1, 3)).toMatchObject([
    { payloadJson: '{"id":9007199254740993}' },
    { payloadJson: '{"structuredContent":{"id":9007199254740993}}' },
  ]);
});

test("a call keeps its Feedback when Codex dropped oversized arguments", async () => {
  const records = await readDuringTurn(item("a", { ...call("find", found), arguments: null }));

  expect(records).toMatchObject([
    { kind: "action", payloadJson: "null" },
    { kind: "feedback", actionPosition: 2 },
  ]);
});

test("an error that the tool returns marks the call as failed", async () => {
  const [, feedback] = await readDuringTurn(item("a", call("find", { ...found, isError: true })));

  expect(feedback).toMatchObject({ kind: "feedback", status: "failed" });
});

test("an error in reaching the tool keeps its message, but not internal details", async () => {
  const error = { message: "Timeout", internal: "private-debug" };

  const [, feedback] = await readDuringTurn(
    item("a", { ...call("find", null), status: "failed", error }),
  );

  expect(feedback).toMatchObject({
    status: "failed",
    payloadJson: '{"message":"Timeout","internal":"[REDACTED]"}',
  });
});

test("Feedback can hold both a result and an error", async () => {
  const [, feedback] = await readDuringTurn(
    item("a", { ...call("find", found), error: { message: "Timeout" } }),
  );

  expect(feedback).toMatchObject({
    status: "failed",
    payloadJson: JSON.stringify({ result: found, error: { message: "Timeout" } }),
  });
});

test("a call that Codex gave no ID is placed where it completed", async () => {
  const { id: _, ...unidentified } = call("find", found);

  const records = await readDuringTurn(
    message("a", "Searching", "commentary"),
    item("a", unidentified),
  );

  expect(records).toMatchObject([
    { kind: "agent", line: 3 },
    { kind: "action", line: 4 },
    { kind: "feedback", line: 4, actionPosition: 3 },
  ]);
});

const started = (milliseconds?: number) =>
  event("a", "item_started", {
    item: { type: "McpToolCall", id: "find" },
    started_at_ms: milliseconds,
  });

test("an Action is placed where its call started", async () => {
  const records = await readDuringTurn(
    started(10),
    message("a", "Searching", "commentary"),
    item("a", call("find", found)),
  );

  expect(records).toMatchObject([
    { kind: "action", line: 3, timestamp: at(10) },
    { kind: "agent", line: 4 },
    { kind: "feedback", line: 5, actionPosition: 2 },
  ]);
});

test("overlapping calls are ordered by time, each with its own Feedback", async () => {
  const records = await readDuringTurn(
    item("a", call("teams", found), { started: 30, completed: 40 }),
    item("a", call("projects", found), { started: 20, completed: 50 }),
  );

  expect(records).toMatchObject([
    { kind: "action", tool: "projects" },
    { kind: "action", tool: "teams" },
    { kind: "feedback", timestamp: at(40), actionPosition: 3 },
    { kind: "feedback", timestamp: at(50), actionPosition: 2 },
  ]);
});

test("events at the same time keep the order of the transcript", async () => {
  const records = await readDuringTurn(
    item("a", call("first", found), { started: 30, completed: 30 }),
    item("a", call("second", found), { started: 30, completed: 30 }),
  );

  expect(records).toMatchObject([
    { kind: "action", tool: "first" },
    { kind: "feedback", actionPosition: 2 },
    { kind: "action", tool: "second" },
    { kind: "feedback", actionPosition: 4 },
  ]);
});

test("an earlier time doesn't move a call across a message without one", async () => {
  const records = await readDuringTurn(
    item("a", call("first", found), { started: 50, completed: 60 }),
    message("a", "Next", "commentary"),
    item("a", call("second", found), { started: 10, completed: 20 }),
  );

  expect(records).toMatchObject([
    { kind: "action", tool: "first" },
    { kind: "feedback" },
    { kind: "agent", text: "Next" },
    { kind: "action", tool: "second" },
    { kind: "feedback" },
  ]);
});

test("Feedback follows its Action even if the clock went backwards", async () => {
  const records = await readDuringTurn(
    item("a", call("find", found), { started: 60, completed: 50 }),
  );

  expect(records).toMatchObject([
    { kind: "action", timestamp: at(60) },
    { kind: "feedback", timestamp: at(50), actionPosition: 2 },
  ]);
});

test("events that say nothing about a call or a message leave no Record", async () => {
  const during = await readDuringTurn(
    event("a", "token_count"),
    event("a", "item_started", { item: { type: "Reasoning", id: "think" } }),
    item("a", call("find", found)),
  );

  expect(during.map(({ kind }) => kind)).toEqual(["action", "feedback"]);
});
