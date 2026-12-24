import { expect, test } from "vite-plus/test";
import { request, readTrial } from "./codex.ts";
import type { Workspace } from "./workspace.ts";

const workspace: Workspace = {
  url: "http://127.0.0.1:5555/mcp",
  authorization: "Bearer private",
  skill: "Only the skill condition gets these instructions.",
  records: [
    {
      ref: "example.R1",
      kind: "request",
      position: 1,
      sourceId: "example",
      content: "Find my ticket.",
    },
  ],
};
test("the conditions expose only the selected evidence interface and instructions", () => {
  const calls = (["transcript", "files", "mcp", "skill"] as const).map((condition) =>
    request(condition, "How did it go?", workspace),
  );
  expect(calls.map((c) => c.prompt.includes(workspace.skill))).toEqual([false, false, false, true]);
  expect(calls.map((c) => c.prompt.includes("Find my ticket."))).toEqual([
    true,
    false,
    false,
    false,
  ]);
  expect(calls.map((c) => c.args.join(" ").includes(workspace.url))).toEqual([
    false,
    false,
    true,
    true,
  ]);
  expect(calls.map((c) => c.args.includes("shell_tool"))).toEqual([true, false, true, true]);
  expect(calls[1]?.prompt).toContain("JSONL");
  for (const { prompt, args } of calls) {
    expect(prompt).toContain("How did it go?");
    expect(prompt + args.join(" ")).not.toContain("private");
  }
});

test("incomplete Codex output and unrelated tools cannot produce trials", () => {
  expect(() => readTrial("", "transcript")).toThrow(SyntaxError);
  const events = [
    { type: "item.completed", item: { type: "command_execution" } },
    { type: "turn.completed", usage: { input_tokens: 4, output_tokens: 5 } },
  ];
  expect(() => readTrial(events.map((x) => JSON.stringify(x)).join("\n"), "mcp")).toThrow(/tool/);
});

test("a progress update followed by a tool call is not a final answer", () => {
  const events = [
    { type: "item.completed", item: { type: "agent_message", text: "Checking now." } },
    {
      type: "item.completed",
      item: {
        type: "mcp_tool_call",
        server: "friction",
        tool: "list_sources",
        arguments: {},
        status: "completed",
      },
    },
    { type: "turn.completed", usage: { input_tokens: 4, output_tokens: 5 } },
  ];
  expect(() => readTrial(events.map((x) => JSON.stringify(x)).join("\n"), "mcp")).toThrow(/answer/);
});

const events = (item: object) =>
  [item, { type: "agent_message", text: "One lookup." }]
    .map((entry) => JSON.stringify({ type: "item.completed", item: entry }))
    .concat(
      JSON.stringify({ type: "turn.completed", usage: { input_tokens: 4, output_tokens: 5 } }),
    )
    .join("\n");

test("only files trials accept shell commands and retain no command output", () => {
  const shell = events({
    type: "command_execution",
    command: "rg ticket",
    status: "completed",
    aggregated_output: "private",
  });
  expect(readTrial(shell, "files").calls).toEqual([
    { tool: "shell", arguments: { command: "rg ticket" }, status: "completed" },
  ]);
  expect(() => readTrial(shell, "skill")).toThrow(/tool/);
  const mcp = events({
    type: "mcp_tool_call",
    server: "friction",
    tool: "list_sources",
    status: "completed",
    arguments: {},
  });
  expect(() => readTrial(mcp, "files")).toThrow(/tool/);
});

test.each([
  { result: { isError: true, content: "private" } },
  { result: { is_error: true, content: "private" } },
  { error: { message: "private" } },
])("MCP failures cannot count as completed reads or leak results", (failure) => {
  const response = events({
    type: "mcp_tool_call",
    server: "friction",
    tool: "read_records",
    status: "completed",
    arguments: {},
    ...failure,
  });
  const { calls } = readTrial(response, "mcp");
  expect(calls[0]?.status).toBe("failed");
  expect(JSON.stringify(calls)).not.toContain("private");
});
