import * as Schema from "effect/Schema";
import { nonTextOmitted } from "../../core/content.ts";
import { actionContent, feedbackContent } from "../session/content.ts";
import { moment, writtenTime, type Moment } from "../session/turn.ts";

const string = Schema.decodeUnknownSync(Schema.String);
const integer = Schema.decodeUnknownSync(Schema.Int);
const object = Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Unknown));
const Name = Schema.Trimmed.check(Schema.isNonEmpty());
const name = Schema.decodeUnknownSync(Name);
const blocks = Schema.decodeUnknownSync(Schema.Array(Schema.Unknown));
type Fields = Record<string, unknown>;

const envelope = Schema.decodeUnknownSync(
  Schema.Struct({
    turn_id: Name,
    thread_id: Schema.optionalKey(Schema.String.check(Schema.isUUID())),
  }),
);
const isTurnEvent = Schema.is(
  Schema.Literals([
    "task_started",
    "item_started",
    "item_completed",
    "task_complete",
    "turn_aborted",
  ]),
);

/** Finds the turn an event belongs to. Codex also writes events that belong to none. */
export function openEnvelope(payload: unknown) {
  const fields = object(payload);
  if (!isTurnEvent(name(fields["type"]))) return undefined;

  const { turn_id: turnId, thread_id: threadId } = envelope(fields);
  return { turnId, threadId: threadId?.toLowerCase(), fields };
}

export type TurnEvent =
  | { type: "requested"; at: Moment; text: string }
  | { type: "replied"; at: Moment; text: string; phase: "intermediate" | "final" | "unstated" }
  | { type: "callStarted"; at: Moment; id: string }
  | {
      type: "callCompleted";
      at: Moment;
      id: string | undefined;
      startedAt: string | undefined;
      action: ReturnType<typeof actionContent>;
      feedback: ReturnType<typeof feedbackContent>;
    }
  | { type: "compacted" }
  | { type: "finished"; at: Moment; answer: unknown }
  | { type: "aborted" }
  | { type: "unrecorded" };

export function parseEvent(event: Fields, line: number, writtenAt: unknown): TurnEvent {
  if (event["type"] === "turn_aborted") return { type: "aborted" };

  const at = moment(line, isoTime(event["completed_at_ms"]) ?? writtenTime(writtenAt));
  switch (event["type"]) {
    case "item_started":
      return parseStartedItem(event, line, writtenAt);
    case "item_completed":
      return parseCompletedItem(event, at);
    case "task_complete":
      return { type: "finished", at, answer: event["last_agent_message"] };
    default:
      return { type: "unrecorded" };
  }
}

function parseStartedItem(event: Fields, line: number, writtenAt: unknown): TurnEvent {
  const item = object(event["item"]);
  if (item["type"] !== "McpToolCall") return { type: "unrecorded" };

  const at = moment(line, isoTime(event["started_at_ms"]) ?? writtenTime(writtenAt));
  return { type: "callStarted", at, id: name(item["id"]) };
}

function parseCompletedItem(event: Fields, at: Moment): TurnEvent {
  const item = object(event["item"]);
  switch (name(item["type"])) {
    case "UserMessage":
      return { type: "requested", at, text: messageText(item["content"]) };
    case "AgentMessage":
      return {
        type: "replied",
        at,
        text: messageText(item["content"]),
        phase: replyPhase(item["phase"]),
      };
    case "McpToolCall":
      return {
        type: "callCompleted",
        at,
        id: item["id"] === undefined ? undefined : name(item["id"]),
        startedAt: isoTime(event["started_at_ms"]),
        action: actionContent(item),
        feedback: feedbackContent(item),
      };
    case "ContextCompaction":
      return { type: "compacted" };
    default:
      return { type: "unrecorded" };
  }
}

function replyPhase(phase: unknown) {
  if (phase == null) return "unstated";
  return phase === "final_answer" ? "final" : "intermediate";
}

function messageText(input: unknown) {
  // Codex text parts are contiguous, including inside words and credentials.
  const parts: string[] = [];
  let previousWasText = false;
  for (const part of blocks(input)) {
    const block = object(part);
    const isText = name(block["type"]).toLowerCase() === "text";
    if (parts.length && !(previousWasText && isText)) parts.push("\n");
    parts.push(isText ? string(block["text"]) : nonTextOmitted);
    previousWasText = isText;
  }
  return parts.join("");
}

function isoTime(milliseconds: unknown) {
  return milliseconds == null ? undefined : new Date(integer(milliseconds)).toISOString();
}
