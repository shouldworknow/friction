import * as Schema from "effect/Schema";
import { parseLosslessJson } from "../../core/json.ts";
import { openEnvelope, parseEvent } from "./events.ts";
import { advance, startTurn, type Turn } from "./turn.ts";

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
  const session = atLine(1, () => decodeHeader(parseLosslessJson(header)).payload.id.toLowerCase());

  const turns = new Map<string, Turn>();
  for (const [index, text] of lines.entries()) {
    const line = index + 2;
    atLine(line, () => {
      const entry = decodeEntry(parseLosslessJson(text));
      if (entry.type === "session_meta") throw new Error("A transcript holds a single session.");
      if (entry.type === "event_msg") readEvent(turns, session, line, entry);
    });
  }
  return { session, turns: [...turns.values()].filter(hasConversation) };
}

function atLine<T>(line: number, read: () => T) {
  try {
    return read();
  } catch {
    // Decoder failures may contain raw transcript fragments.
    throw new CodexSourceError("Invalid or unsupported Codex session at line " + line + ".");
  }
}

function readEvent(turns: Map<string, Turn>, session: string, line: number, entry: Entry) {
  const event = openEnvelope(entry.payload);
  if (!event) return;
  if (event.threadId !== undefined && event.threadId !== session)
    throw new Error("The event belongs to another session.");

  const turn = turns.get(event.turnId) ?? startTurn(turns.size + 1, line);
  turns.set(event.turnId, turn);
  if (turn.state !== "interrupted") advance(turn, parseEvent(event.fields, line, entry.timestamp));
}

// A standalone /compact occupies a turn in Codex but adds no conversation Records.
function hasConversation(turn: Turn) {
  return turn.state !== "complete" || turn.records.length > 0;
}
