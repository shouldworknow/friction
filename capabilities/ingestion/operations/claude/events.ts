import * as Schema from "effect/Schema";
import { nonTextOmitted } from "../../core/content.ts";
import { actionContent, feedbackContent } from "../session/content.ts";
import { lineAndTime, writtenTime, type LineAndTime } from "../session/turn.ts";
import type { Entry } from "../session/unreadable.ts";

const Block = Schema.StructWithRest(Schema.Struct({ type: Schema.String }), [
  Schema.Record(Schema.String, Schema.Unknown),
]);
type Block = typeof Block.Type;
const Content = Schema.Union([Schema.String, Schema.Array(Block)]);
const Origin = Schema.optionalKey(Schema.Struct({ kind: Schema.String }));

const string = Schema.decodeUnknownSync(Schema.String);
const toolInput = Schema.decodeUnknownSync(
  Schema.NullOr(Schema.Record(Schema.String, Schema.Unknown)),
);
const response = Schema.decodeUnknownSync(
  Schema.Struct({
    id: Schema.String,
    stop_reason: Schema.optionalKey(Schema.NullOr(Schema.String)),
    content: Schema.Array(Block),
  }),
);
const userEntry = Schema.decodeUnknownSync(
  Schema.Struct({
    promptId: Schema.optionalKey(Schema.String),
    origin: Origin,
    message: Schema.Struct({ content: Content }),
  }),
);
const isQueuedPrompt = Schema.is(
  Schema.Struct({
    type: Schema.Literal("queued_command"),
    commandMode: Schema.Literal("prompt"),
    prompt: Content,
    origin: Origin,
  }),
);

export type SessionEvent =
  /** `prompt` identifies what the turn answers. It's absent for a message sent during a turn. */
  | {
      type: "requested";
      at: LineAndTime;
      prompt?: string | undefined;
      text: string;
      queued: boolean;
    }
  /** Claude Code wrote something as the user that isn't a request, such as a command's output. */
  | { type: "prompted"; prompt: string | undefined }
  | { type: "replied"; at: LineAndTime; response: string; text: string; final: boolean }
  | {
      type: "called";
      at: LineAndTime;
      response: string;
      id: string;
      action: ReturnType<typeof actionContent>;
    }
  /** The agent used a tool that isn't recorded. */
  | { type: "worked"; at: LineAndTime; response: string }
  | {
      type: "returned";
      at: LineAndTime;
      id: string;
      feedback: () => ReturnType<typeof feedbackContent>;
    }
  | { type: "interrupted" };

export function parseEvents(entry: Entry, line: number): SessionEvent[] {
  // Subagents work in a conversation of their own.
  if (entry["isSidechain"] === true) return [];

  const at = lineAndTime(line, writtenTime(entry["timestamp"]));
  switch (entry.type) {
    case "user":
      return parseUser(entry, at);
    case "assistant":
      return repliedWithoutModel(entry) ? [] : parseResponse(entry["message"], at);
    case "attachment":
      return parseAttachment(entry["attachment"], at);
    default:
      return [];
  }
}

// Claude Code replies itself after an API error or when an interrupted session resumes.
function repliedWithoutModel({ isApiErrorMessage, message }: Entry) {
  return isApiErrorMessage === true || isSynthetic(message);
}

const isSynthetic = Schema.is(Schema.Struct({ model: Schema.Literal("<synthetic>") }));

function parseUser(entry: Entry, at: LineAndTime): SessionEvent[] {
  if (entry["isMeta"] === true || entry["isCompactSummary"] === true) return [];

  const { promptId: prompt, origin, message } = userEntry(entry);
  const { content } = message;
  const results = typeof content === "string" ? [] : content.filter(isToolResult);
  if (results.length) return results.map((block) => parseResult(block, at));

  const text = messageText(content);
  if (origin?.kind !== "human") {
    if (text.startsWith("[Request interrupted by user")) return [{ type: "interrupted" }];
    if (origin || writtenByClaudeCode.test(text)) return [{ type: "prompted", prompt }];
  }
  return [{ type: "requested", at, prompt, text, queued: false }];
}

// A skill starts with <command-message> instead. Skills and goals do go to the agent as requests.
const writtenByClaudeCode =
  /^\s*<(?:bash-(?:input|stdout|stderr)|local-command-[a-z]+|command-name(?!>\/goal<)|task-notification)>/;

const isToolResult = (block: Block) => block.type === "tool_result";

function parseResult(block: Block, at: LineAndTime): SessionEvent {
  // Only results of recorded calls have to be readable.
  return {
    type: "returned",
    at,
    id: string(block["tool_use_id"]),
    feedback: () => resultContent(block),
  };
}

// Claude Code keeps two parts of an MCP result: its content and whether it's an error.
function resultContent({ content = [], is_error: isError }: Block) {
  return feedbackContent({
    result: {
      content: typeof content === "string" ? [{ type: "text", text: content }] : content,
      ...(isError === true && { isError }),
    },
  });
}

function parseResponse(message: unknown, at: LineAndTime): SessionEvent[] {
  const { id, stop_reason: stop, content } = response(message);
  return content.flatMap((block) => parseBlock(block, { at, response: id }, stop === "end_turn"));
}

function parseBlock(
  block: Block,
  origin: { at: LineAndTime; response: string },
  final: boolean,
): SessionEvent[] {
  if (block.type === "text") {
    const text = string(block["text"]);
    return text.trim() ? [{ type: "replied", ...origin, text, final }] : [];
  }
  if (block.type !== "tool_use") return [];

  const [prefix, server = "", ...tool] = string(block["name"]).split("__");
  if (prefix !== "mcp") return [{ type: "worked", ...origin }];
  const action = actionContent({
    server,
    tool: tool.join("__"),
    arguments: toolInput(block["input"]),
  });
  return [{ type: "called", ...origin, id: string(block["id"]), action }];
}

function parseAttachment(attachment: unknown, at: LineAndTime): SessionEvent[] {
  if (!isQueuedPrompt(attachment)) return [];
  if (attachment.origin && attachment.origin.kind !== "human") return [];
  return [{ type: "requested", at, text: messageText(attachment.prompt), queued: true }];
}

function messageText(content: typeof Content.Type) {
  if (typeof content === "string") return content;
  return content
    .map((block) => (block.type === "text" ? string(block["text"]) : nonTextOmitted))
    .join("\n");
}
