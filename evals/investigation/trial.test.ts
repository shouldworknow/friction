import { expect, test } from "vite-plus/test";
import { readTrial } from "./trial.ts";

const message = { type: "agent_message", text: "One lookup." };
const shellCall = {
  type: "command_execution",
  command: "rg ticket",
  status: "completed",
  aggregated_output: "private",
};
const frictionCall = {
  type: "mcp_tool_call",
  server: "friction",
  tool: "read_records",
  status: "completed",
  arguments: {},
};

function output(...items: object[]) {
  const events = [
    ...items.map((item) => ({ type: "item.completed", item })),
    { type: "turn.completed", usage: { input_tokens: 4, output_tokens: 5 } },
  ];
  return events.map((event) => JSON.stringify(event)).join("\n");
}

test("a trial keeps the final answer and token usage", () => {
  expect(readTrial(output(message), "transcript")).toEqual({
    answer: "One lookup.",
    usage: { input_tokens: 4, output_tokens: 5 },
    calls: [],
  });
});

test("empty output is not a trial", () => {
  expect(() => readTrial("", "transcript")).toThrow(SyntaxError);
});

test("output that stops before the turn completes is not a trial", () => {
  const [unfinished = ""] = output(message).split("\n");

  expect(() => readTrial(unfinished, "transcript")).toThrow(/turn\.completed/);
});

test("a progress update followed by a tool call is not a final answer", () => {
  const progress = { type: "agent_message", text: "Checking now." };

  expect(() => readTrial(output(progress, frictionCall), "mcp")).toThrow("Missing final answer.");
});

test("a blank message is not a final answer", () => {
  const blank = { type: "agent_message", text: " " };

  expect(() => readTrial(output(blank), "mcp")).toThrow("Missing final answer.");
});

test.each(["reasoning", "todo_list", "error"])("%s events don't count as tool calls", (type) => {
  expect(readTrial(output({ type }, message), "transcript").calls).toEqual([]);
});

test("a forbidden call is rejected even if it never completes", () => {
  const started = JSON.stringify({ type: "item.started", item: shellCall });

  expect(() => readTrial([started, output(message)].join("\n"), "mcp")).toThrow(
    "Unexpected Codex tool",
  );
});

test("a call counts once, when it completes", () => {
  const started = { type: "item.started", item: { ...frictionCall, status: "in_progress" } };
  const stdout = [JSON.stringify(started), output(frictionCall, message)].join("\n");

  expect(readTrial(stdout, "mcp").calls).toEqual([frictionCall]);
});

test("a files trial keeps its shell commands without their output", () => {
  expect(readTrial(output(shellCall, message), "files").calls).toEqual([
    { tool: "shell", arguments: { command: "rg ticket" }, status: "completed" },
  ]);
});

test.each(["mcp", "skill"] as const)("the %s condition can use Friction", (condition) => {
  expect(readTrial(output(frictionCall, message), condition).calls).toEqual([frictionCall]);
});

test.each([
  { condition: "transcript", tool: "shell", call: shellCall },
  { condition: "transcript", tool: "Friction", call: frictionCall },
  { condition: "files", tool: "Friction", call: frictionCall },
  { condition: "mcp", tool: "shell", call: shellCall },
  { condition: "skill", tool: "shell", call: shellCall },
] as const)("the $condition condition can't use $tool", ({ condition, call }) => {
  expect(() => readTrial(output(call, message), condition)).toThrow("Unexpected Codex tool");
});

const failures = [
  { result: { isError: true, content: "private" } },
  { result: { is_error: true, content: "private" } },
  { error: { message: "private" } },
];

test.each(failures)("a lookup that returns %j counts as failed", (failure) => {
  const { calls } = readTrial(output({ ...frictionCall, ...failure }, message), "mcp");

  expect(calls).toMatchObject([{ status: "failed" }]);
});

test.each([{ result: { content: "private" } }, ...failures])(
  "a trial leaves out what a lookup returned: %j",
  (response) => {
    const { calls } = readTrial(output({ ...frictionCall, ...response }, message), "mcp");

    expect(JSON.stringify(calls)).not.toContain("private");
  },
);
