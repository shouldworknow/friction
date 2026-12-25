import * as Schema from "effect/Schema";
import { parseLosslessJson } from "../../core/json.ts";
import { atLine, parseEntry, UnreadableLine, type Entry } from "../session/unreadable.ts";
import { openEnvelope, parseEvent } from "./events.ts";
import { advance, inEventOrder, startTurn, type Turn } from "./turn.ts";

const decodeHeader = Schema.decodeUnknownSync(
  Schema.Struct({
    type: Schema.Literal("session_meta"),
    payload: Schema.Struct({ id: Schema.String.check(Schema.isUUID()) }),
  }),
);

export function readTranscript(jsonl: string) {
  const [header = "", ...lines] = jsonl.trimEnd().split("\n");
  const session = atLine("Codex", 1, () => readHeader(header));

  const turns = new Map<string, Turn>();
  for (const [index, text] of lines.entries()) {
    const line = index + 2;
    atLine("Codex", line, () => {
      const entry = parseEntry(text);
      if (entry.type === "session_meta") throw new UnreadableLine("secondHeader");
      if (entry.type === "event_msg") readEvent(turns, session, line, entry);
    });
  }
  return {
    session,
    turns: [...turns.values()]
      .filter(hasConversation)
      .map((turn) => ({ ...turn, records: inEventOrder(turn.records) })),
  };
}

function readHeader(text: string) {
  try {
    return decodeHeader(parseLosslessJson(text)).payload.id.toLowerCase();
  } catch {
    throw new UnreadableLine("noHeader");
  }
}

function readEvent(turns: Map<string, Turn>, session: string, line: number, entry: Entry) {
  const event = openEnvelope(entry["payload"]);
  if (!event) return;
  if (event.threadId !== undefined && event.threadId !== session)
    throw new UnreadableLine("otherSession");

  const turn = turns.get(event.turnId) ?? startTurn(turns.size + 1, line);
  turns.set(event.turnId, turn);
  if (turn.state !== "interrupted")
    advance(turn, parseEvent(event.fields, line, entry["timestamp"]));
}

// A standalone /compact occupies a turn in Codex but adds no conversation Records.
function hasConversation(turn: Turn) {
  return turn.state !== "complete" || turn.records.length > 0;
}
