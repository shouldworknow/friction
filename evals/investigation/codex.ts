import { Schema } from "effect";
import {
  readEvents,
  tokenVariable,
  usesMcp,
  type Condition,
  type Investigator,
} from "./investigator.ts";
import type { Workspace } from "./workspace.ts";

const model = "gpt-6.2-astra";

function codexArguments(condition: Condition, workspace: Workspace) {
  const args = [
    "exec",
    "--ephemeral",
    "--ignore-user-config",
    "--ignore-rules",
    "--skip-git-repo-check",
    "--sandbox",
    "read-only",
    "--model",
    model,
    "-c",
    'model_reasoning_effort="low"',
    "--disable",
    "memories",
    "--disable",
    "in_app_browser",
    "--enable",
    "omit_skill_descriptions",
    "--disable",
    "apps",
    "--disable",
    "plugins",
    "--disable",
    "multi_agent",
    "--enable",
    "skip_host_skill_discovery",
    "-c",
    'web_search="disabled"',
  ];
  if (condition !== "files") args.push("--disable", "shell_tool");
  if (usesMcp(condition)) {
    args.push(
      "-c",
      "mcp_servers.friction.url=" + JSON.stringify(workspace.url),
      "-c",
      `mcp_servers.friction.bearer_token_env_var="${tokenVariable}"`,
      "-c",
      "mcp_servers.friction.required=true",
    );
  }
  args.push("--json", "-");
  return args;
}

const completion = Schema.Struct({
  type: Schema.Literal("turn.completed"),
  usage: Schema.Struct({
    input_tokens: Schema.Int,
    output_tokens: Schema.Int,
    cached_input_tokens: Schema.optionalKey(Schema.Int),
  }),
});
const itemEvent = Schema.Struct({
  type: Schema.Literals(["item.started", "item.completed"]),
  item: Schema.StructWithRest(Schema.Struct({ type: Schema.String }), [
    Schema.Record(Schema.String, Schema.Json),
  ]),
});
const mcpCall = Schema.Struct({
  type: Schema.Literal("mcp_tool_call"),
  server: Schema.Literal("friction"),
  tool: Schema.Literals(["list_sources", "read_records"]),
  arguments: Schema.Json,
  status: Schema.String,
});

const failedResult = Schema.Union([
  Schema.Struct({ isError: Schema.Literal(true) }),
  Schema.Struct({ is_error: Schema.Literal(true) }),
]);

const shellCall = Schema.Struct({
  type: Schema.Literal("command_execution"),
  command: Schema.String,
  status: Schema.String,
});

function toolCall(condition: Condition, item: (typeof itemEvent.Type)["item"]) {
  if (condition === "files" && Schema.is(shellCall)(item)) {
    return { tool: "shell", arguments: { command: item.command }, status: item.status };
  }
  if (usesMcp(condition) && Schema.is(mcpCall)(item)) {
    const call = Schema.decodeUnknownSync(mcpCall)(item);
    if (item["error"] != null || Schema.is(failedResult)(item["result"])) {
      return { ...call, status: "failed" };
    }
    return call;
  }
  throw new Error("Unexpected Codex tool or event.");
}

function readTrial(stdout: string, condition: Condition) {
  const events = readEvents(stdout);
  const { usage } = Schema.decodeUnknownSync(completion)(events.at(-1));
  const calls = [];
  const items = events.filter(Schema.is(itemEvent));
  for (const { type, item } of items) {
    if (["agent_message", "error", "reasoning", "todo_list"].includes(item.type)) continue;
    const call = toolCall(condition, item);
    if (type === "item.completed") calls.push(call);
  }
  return { answer: finalAnswer(items.at(-1)), usage, calls };
}

function finalAnswer(last: typeof itemEvent.Type | undefined) {
  const answer = last?.item["text"];
  if (
    last?.type !== "item.completed" ||
    last.item.type !== "agent_message" ||
    typeof answer !== "string" ||
    !answer.trim()
  )
    throw new Error("Missing final answer.");
  return answer;
}

export const codex: Investigator = {
  command: "codex",
  model,
  profileVariable: "CODEX_HOME",
  arguments: codexArguments,
  readTrial,
};
