import { Schema } from "effect";
import { usesFriction, type Condition } from "./conditions.ts";

export const TokenUsage = Schema.Struct({
  input_tokens: Schema.Int,
  output_tokens: Schema.Int,
  cached_input_tokens: Schema.optionalKey(Schema.Int),
});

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

export function readTrial(stdout: string, condition: Condition) {
  const events = stdout
    .trim()
    .split("\n")
    .map((line): unknown => JSON.parse(line));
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

function completedCalls(items: readonly (typeof ItemEvent.Type)[], condition: Condition) {
  const calls = [];
  for (const { type, item } of items) {
    if (itemsWithoutTools.includes(item.type)) continue;
    const call = allowedCall(item, condition);
    if (type === "item.completed") calls.push(call);
  }
  return calls;
}

function allowedCall(item: Item, condition: Condition) {
  if (condition === "files" && Schema.is(ShellCall)(item)) {
    return { tool: "shell", arguments: { command: item.command }, status: item.status };
  }
  if (usesFriction(condition) && Schema.is(FrictionCall)(item)) {
    const { type, server, tool } = item;
    const status = hasFailed(item) ? "failed" : item.status;
    return { type, server, tool, arguments: item.arguments, status };
  }
  throw new Error("Unexpected Codex tool or event.");
}

function hasFailed(item: Item) {
  return item["error"] != null || Schema.is(FailedResult)(item["result"]);
}
