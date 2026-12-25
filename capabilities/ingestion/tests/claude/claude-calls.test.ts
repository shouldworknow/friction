import { expect, test } from "vite-plus/test";
import {
  answer,
  call,
  injected,
  readRecords,
  readSession,
  request,
  result,
  say,
} from "../../testing/claude-session.ts";

/** Reads entries that happen between a request and its answer, without the Records of those two. */
async function readDuringTurn(...entries: object[]) {
  const records = await readRecords(request("a", "Find it"), ...entries, answer("end", "Done"));
  return records.slice(1, -1);
}

test("an MCP call becomes an Action linked to its Feedback", async () => {
  expect(
    await readDuringTurn(
      call("m1", "t1", "mcp__harbor__find_issue", { query: "stalls" }),
      result("a", "t1", [{ type: "text", text: "HAR-7" }]),
    ),
  ).toMatchObject([
    {
      kind: "action",
      turn: 1,
      line: 2,
      server: "harbor",
      tool: "find_issue",
      payloadJson: '{"query":"stalls"}',
    },
    {
      kind: "feedback",
      turn: 1,
      line: 3,
      actionPosition: 2,
      status: "completed",
      payloadJson: '{"content":[{"type":"text","text":"HAR-7"}]}',
    },
  ]);
});

test("the server's name ends at the first separator", async () => {
  const [action] = await readDuringTurn(
    call("m1", "t1", "mcp__harbor__count__open"),
    result("a", "t1", "12"),
  );

  expect(action).toMatchObject({ server: "harbor", tool: "count__open" });
});

test("Feedback saved as plain text looks the same as in blocks", async () => {
  const [, feedback] = await readDuringTurn(
    call("m1", "t1", "mcp__harbor__count"),
    result("a", "t1", "12 open"),
  );

  expect(feedback).toMatchObject({ payloadJson: '{"content":[{"type":"text","text":"12 open"}]}' });
});

test("a call can return nothing", async () => {
  const [, feedback] = await readDuringTurn(
    call("m1", "t1", "mcp__harbor__archive"),
    result("a", "t1", undefined),
  );

  expect(feedback).toMatchObject({ status: "completed", payloadJson: '{"content":[]}' });
});

test("an error is failed Feedback", async () => {
  const [, feedback] = await readDuringTurn(
    call("m1", "t1", "mcp__harbor__save"),
    result("a", "t1", "Title too short", { is_error: true }),
  );

  expect(feedback).toMatchObject({
    status: "failed",
    payloadJson: '{"content":[{"type":"text","text":"Title too short"}],"isError":true}',
  });
});

test("Feedback that says it isn't an error looks like any other", async () => {
  const [, feedback] = await readDuringTurn(
    call("m1", "t1", "mcp__harbor__save"),
    result("a", "t1", "Saved", { is_error: false }),
  );

  expect(feedback).toMatchObject({
    status: "completed",
    payloadJson: '{"content":[{"type":"text","text":"Saved"}]}',
  });
});

test("an image in Feedback leaves a note in its place", async () => {
  const image = { type: "image", source: { type: "base64", data: "private-image" } };

  const [, feedback] = await readDuringTurn(
    call("m1", "t1", "mcp__harbor__chart"),
    result("a", "t1", [image]),
  );

  expect(feedback).toMatchObject({
    payloadJson: '{"content":[{"type":"image","data":"[non-text content omitted]"}]}',
  });
});

declare const JSON: typeof globalThis.JSON & { rawJSON(text: string): unknown };

test("large numbers keep every digit", async () => {
  const [action] = await readDuringTurn(
    call("m1", "t1", "mcp__harbor__open", { id: JSON.rawJSON("9007199254740993") }),
    result("a", "t1", "Opened"),
  );

  expect(action).toMatchObject({ payloadJson: '{"id":9007199254740993}' });
});

// Claude Code can run a call and save its result while the rest of the response arrives.
test("Feedback comes after every Action the agent chose before seeing it", async () => {
  const records = await readDuringTurn(
    call("m1", "t1", "mcp__harbor__first"),
    result("a", "t1", "One"),
    call("m1", "t2", "mcp__harbor__second"),
    result("a", "t2", "Two"),
    call("m2", "t3", "mcp__harbor__third"),
    result("a", "t3", "Three"),
  );

  expect(records).toMatchObject([
    { kind: "action", tool: "first" },
    { kind: "action", tool: "second" },
    { kind: "feedback", actionPosition: 2 },
    { kind: "feedback", actionPosition: 3 },
    { kind: "action", tool: "third" },
    { kind: "feedback", actionPosition: 6 },
  ]);
});

test("a message sent during a response comes after the Feedback saved before it", async () => {
  const sent = { type: "queued_command", commandMode: "prompt", prompt: "Skip Friday" };

  const records = await readDuringTurn(
    call("m1", "t1", "mcp__harbor__first"),
    result("a", "t1", "One"),
    { type: "attachment", attachment: sent },
    say("m2", "Skipping it"),
  );

  expect(records.map(({ kind }) => kind)).toEqual(["action", "feedback", "request", "agent"]);
});

test("a reminder between two calls doesn't separate them from their turn", async () => {
  const records = await readDuringTurn(
    call("m1", "t1", "mcp__harbor__first"),
    injected("z", "private-reminder", { isMeta: true }),
    result("a", "t1", "One"),
  );

  expect(records.map(({ turn }) => turn)).toEqual([1, 1]);
});

test("Feedback saved after the answer still belongs to its Action", async () => {
  const records = await readRecords(
    request("a", "Find it"),
    call("m1", "t1", "mcp__harbor__find"),
    answer("m2", "Done"),
    result("a", "t1", "Found"),
  );

  expect(records.slice(1)).toMatchObject([
    { kind: "action" },
    { kind: "agent", phase: "final" },
    { kind: "feedback", actionPosition: 2 },
  ]);
});

test("a turn with a call that never returned is left out", async () => {
  const session = await readSession(
    request("a", "private-request"),
    call("m1", "t1", "mcp__harbor__private-tool"),
    answer("m2", "private-answer"),
    request("b", "Two"),
    answer("m3", "Second"),
  );

  expect(session).toMatchObject({ completedTurns: 1, omittedTurns: [1] });
  expect(JSON.stringify(session)).not.toContain("private-");
});
