import { expect, test } from "vite-plus/test";
import { codex } from "./codex.ts";
import { inspections, type Inspection } from "../conditions.ts";

const workspace = {
  url: "http://127.0.0.1:5555/mcp",
  token: "private",
  sourceIds: ["src_a"],
  skill: "Investigate carefully.",
  analyses: { url: "http://127.0.0.1:5555/api/analyses", authorization: "secret", workspace: "W" },
  records: [
    { ref: "src_a.R1", kind: "request", position: 1, sourceId: "src_a", content: "Find it." },
  ],
} as const;

const options = (condition: Inspection) =>
  codex.arguments(condition, workspace, "/tmp/evidence").join(" ");
const conditionsWith = (option: string) =>
  inspections.filter((condition) => options(condition).includes(option));

test("only the files condition can use the shell", () => {
  expect(conditionsWith("--disable shell_tool")).toEqual(["transcript", "mcp", "skill"]);
});

test("only the mcp and skill conditions connect to Friction", () => {
  expect(conditionsWith(workspace.url)).toEqual(["mcp", "skill"]);
});

test("Codex must connect to Friction and reads the credential from its environment", () => {
  expect(codex.arguments("mcp", workspace, "/tmp/evidence")).toEqual(
    expect.arrayContaining([
      `mcp_servers.friction.url="${workspace.url}"`,
      'mcp_servers.friction.bearer_token_env_var="FRICTION_EVAL_TOKEN"',
      "mcp_servers.friction.required=true",
    ]),
  );
});

test.each(inspections)("the %s condition can't change files or search the web", (condition) => {
  expect(options(condition)).toContain("--sandbox read-only");
  expect(options(condition)).toContain('web_search="disabled"');
});

test.each(inspections)("the %s condition ignores the developer's own setup", (condition) => {
  expect(options(condition)).toContain("--ignore-user-config");
  for (const feature of ["memories", "apps", "plugins", "multi_agent"]) {
    expect(options(condition)).toContain(`--disable ${feature}`);
  }
});

test.each(inspections)("the %s condition keeps the credential out of the command", (condition) => {
  expect(options(condition)).not.toContain(workspace.token);
});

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
  expect(codex.readTrial(output(message), "transcript")).toEqual({
    answer: "One lookup.",
    usage: { input_tokens: 4, output_tokens: 5 },
    calls: [],
  });
});

test("empty output is not a trial", () => {
  expect(() => codex.readTrial("", "transcript")).toThrow(SyntaxError);
});

test("output that stops before the turn completes is not a trial", () => {
  const [unfinished = ""] = output(message).split("\n");

  expect(() => codex.readTrial(unfinished, "transcript")).toThrow(/turn\.completed/);
});

test("a progress update followed by a tool call is not a final answer", () => {
  const progress = { type: "agent_message", text: "Checking now." };

  expect(() => codex.readTrial(output(progress, frictionCall), "mcp")).toThrow(
    "Missing final answer.",
  );
});

test("a blank message is not a final answer", () => {
  const blank = { type: "agent_message", text: " " };

  expect(() => codex.readTrial(output(blank), "mcp")).toThrow("Missing final answer.");
});

test.each(["reasoning", "todo_list", "error"])("%s events don't count as tool calls", (type) => {
  expect(codex.readTrial(output({ type }, message), "transcript").calls).toEqual([]);
});

test("a forbidden call is rejected even if it never completes", () => {
  const started = JSON.stringify({ type: "item.started", item: shellCall });

  expect(() => codex.readTrial([started, output(message)].join("\n"), "mcp")).toThrow(
    "Unexpected Codex tool",
  );
});

test("a call counts once, when it completes", () => {
  const started = { type: "item.started", item: { ...frictionCall, status: "in_progress" } };
  const stdout = [JSON.stringify(started), output(frictionCall, message)].join("\n");

  expect(codex.readTrial(stdout, "mcp").calls).toEqual([frictionCall]);
});

test("a files trial keeps its shell commands without their output", () => {
  expect(codex.readTrial(output(shellCall, message), "files").calls).toEqual([
    { tool: "shell", arguments: { command: "rg ticket" }, status: "completed" },
  ]);
});

test.each(["mcp", "skill"] as const)("the %s condition can use Friction", (condition) => {
  expect(codex.readTrial(output(frictionCall, message), condition).calls).toEqual([frictionCall]);
});

test.each([
  { condition: "transcript", tool: "shell", call: shellCall },
  { condition: "transcript", tool: "Friction", call: frictionCall },
  { condition: "files", tool: "Friction", call: frictionCall },
  { condition: "mcp", tool: "shell", call: shellCall },
  { condition: "skill", tool: "shell", call: shellCall },
] as const)("the $condition condition can't use $tool", ({ condition, call }) => {
  expect(() => codex.readTrial(output(call, message), condition)).toThrow("Unexpected Codex tool");
});

const failures = [
  { result: { isError: true, content: "private" } },
  { result: { is_error: true, content: "private" } },
  { error: { message: "private" } },
];

test.each(failures)("a lookup that returns %j counts as failed", (failure) => {
  const { calls } = codex.readTrial(output({ ...frictionCall, ...failure }, message), "mcp");

  expect(calls).toMatchObject([{ status: "failed" }]);
});

test.each([{ result: { content: "private" } }, ...failures])(
  "a trial leaves out what a lookup returned: %j",
  (response) => {
    const { calls } = codex.readTrial(output({ ...frictionCall, ...response }, message), "mcp");

    expect(JSON.stringify(calls)).not.toContain("private");
  },
);
