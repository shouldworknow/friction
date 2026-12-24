import * as Schema from "effect/Schema";
import { parseLosslessJson } from "../../core/json.ts";
import { openEnvelope, parseEvent } from "./events.ts";
import { advance, startTurn, type Turn } from "./turn.ts";
import { UnreadableLine } from "./unreadable.ts";

export class CodexSourceError extends Error {}

const decodeHeader = Schema.decodeUnknownSync(
  Schema.Struct({
    type: Schema.Literal("session_meta"),
    payload: Schema.Struct({ id: Schema.String.check(Schema.isUUID()) }),
  }),
);
const decodeEntry = Schema.decodeUnknownSync(
  Schema.Struct({
    type: Schema.Trimmed.check(Schema.isNonEmpty()),
    timestamp: Schema.optionalKey(Schema.Unknown),
    payload: Schema.optionalKey(Schema.Unknown),
  }),
);
type Entry = ReturnType<typeof decodeEntry>;

export function readTranscript(jsonl: string) {
  const [header = "", ...lines] = jsonl.trimEnd().split("\n");
  const session = atLine(1, () => readHeader(header));

  const turns = new Map<string, Turn>();
  for (const [index, text] of lines.entries()) {
    const line = index + 2;
    atLine(line, () => {
      const entry = decodeEntry(parseLine(text));
      if (entry.type === "session_meta") throw new UnreadableLine("secondHeader");
      if (entry.type === "event_msg") readEvent(turns, session, line, entry);
    });
  }
  return { session, turns: [...turns.values()].filter(hasConversation) };
}

function atLine<T>(line: number, read: () => T) {
  try {
    return read();
  } catch (error) {
    // Decoder failures may contain raw transcript fragments.
    const { message } = error instanceof UnreadableLine ? error : new UnreadableLine("unsupported");
    throw new CodexSourceError(`Can't read line ${line} of this Codex session. ${message}`);
  }
}

function readHeader(text: string) {
  try {
    return decodeHeader(parseLosslessJson(text)).payload.id.toLowerCase();
  } catch {
    throw new UnreadableLine("noHeader");
  }
}

function parseLine(text: string) {
  try {
    return parseLosslessJson(text);
  } catch {
    throw new UnreadableLine("notJson");
  }
}

function readEvent(turns: Map<string, Turn>, session: string, line: number, entry: Entry) {
  const event = openEnvelope(entry.payload);
  if (!event) return;
  if (event.threadId !== undefined && event.threadId !== session)
    throw new UnreadableLine("otherSession");

  const turn = turns.get(event.turnId) ?? startTurn(turns.size + 1, line);
  turns.set(event.turnId, turn);
  if (turn.state !== "interrupted") advance(turn, parseEvent(event.fields, line, entry.timestamp));
}

// A standalone /compact occupies a turn in Codex but adds no conversation Records.
function hasConversation(turn: Turn) {
  return turn.state !== "complete" || turn.records.length > 0;
}
