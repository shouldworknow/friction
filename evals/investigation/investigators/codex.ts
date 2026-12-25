import { Schema } from "effect";
import { usesMcp, type Inspection } from "../conditions.ts";
import { readEvents, tokenVariable, type Investigator } from "./investigator.ts";
import { TokenUsage } from "../results.ts";
import type { Workspace } from "../workspace.ts";

const model = "gpt-6.2-astra";

const setting = (name: string, value: string | boolean) => [
  "-c",
  `${name}=${JSON.stringify(value)}`,
];
const enable = (feature: string) => ["--enable", feature];
const disable = (feature: string) => ["--disable", feature];

const sharedOptions = [
  "--ephemeral",
  "--ignore-user-config",
  "--ignore-rules",
  "--skip-git-repo-check",
  "--json",
  "--sandbox",
  "read-only",
  "--model",
  model,
  ...setting("model_reasoning_effort", "low"),
  ...setting("web_search", "disabled"),
  ...["omit_skill_descriptions", "skip_host_skill_discovery"].flatMap(enable),
  ...["memories", "in_app_browser", "apps", "plugins", "multi_agent"].flatMap(disable),
];

const frictionServer = (url: string) => [
  ...setting("mcp_servers.friction.url", url),
  ...setting("mcp_servers.friction.bearer_token_env_var", tokenVariable),
  ...setting("mcp_servers.friction.required", true),
];

function codexArguments(condition: Inspection, { url }: Workspace) {
  return [
    "exec",
    ...sharedOptions,
    ...(condition === "files" ? [] : disable("shell_tool")),
    ...(usesMcp(condition) ? frictionServer(url) : []),
    "-",
  ];
}

const TurnCompleted = Schema.Struct({ type: Schema.Literal("turn.completed"), usage: TokenUsage });

const ItemEvent = Schema.Struct({
  type: Schema.Literals(["item.started", "item.completed"]),
  item: Schema.StructWithRest(Schema.Struct({ type: Schema.String }), [
    Schema.Record(Schema.String, Schema.Json),
  ]),
});
type Item = (typeof ItemEvent.Type)["item"];

const FinalMessage = Schema.Struct({
  type: Schema.Literal("item.completed"),
  item: Schema.Struct({ type: Schema.Literal("agent_message"), text: Schema.String }),
});

const ShellCall = Schema.Struct({
  type: Schema.Literal("command_execution"),
  command: Schema.String,
  status: Schema.String,
});

const FrictionCall = Schema.Struct({
  type: Schema.Literal("mcp_tool_call"),
  server: Schema.Literal("friction"),
  tool: Schema.Literals(["list_sources", "read_records"]),
  arguments: Schema.Json,
  status: Schema.String,
});

const FailedResult = Schema.Union([
  Schema.Struct({ isError: Schema.Literal(true) }),
  Schema.Struct({ is_error: Schema.Literal(true) }),
]);

function readTrial(stdout: string, condition: Inspection) {
  const events = readEvents(stdout);
  const { usage } = Schema.decodeUnknownSync(TurnCompleted)(events.at(-1));
  const items = events.filter(Schema.is(ItemEvent));
  const calls = completedCalls(items, condition);
  return { answer: finalAnswer(items.at(-1)), usage, calls };
}

function finalAnswer(lastItem: unknown) {
  if (!Schema.is(FinalMessage)(lastItem) || !lastItem.item.text.trim()) {
    throw new Error("Missing final answer.");
  }
  return lastItem.item.text;
}

const itemsWithoutTools = ["agent_message", "error", "reasoning", "todo_list"];

function completedCalls(items: readonly (typeof ItemEvent.Type)[], condition: Inspection) {
  const calls = [];
  for (const { type, item } of items) {
    if (itemsWithoutTools.includes(item.type)) continue;
    const call = allowedCall(item, condition);
    if (type === "item.completed") calls.push(call);
  }
  return calls;
}

function allowedCall(item: Item, condition: Inspection) {
  if (condition === "files" && Schema.is(ShellCall)(item)) {
    return { tool: "shell", arguments: { command: item.command }, status: item.status };
  }
  if (usesMcp(condition) && Schema.is(FrictionCall)(item)) {
    const { type, server, tool } = item;
    const status = hasFailed(item) ? "failed" : item.status;
    return { type, server, tool, arguments: item.arguments, status };
  }
  throw new Error("Unexpected Codex tool or event.");
}

function hasFailed(item: Item) {
  return item["error"] != null || Schema.is(FailedResult)(item["result"]);
}

export const codex: Investigator = {
  command: "codex",
  model,
  profileVariable: "CODEX_HOME",
  arguments: codexArguments,
  readTrial,
};
