import { codexSessionId } from "../../integrations/codex-selection.ts";
import { atLine, parseEntry, unreadable, type Entry } from "../../core/session/unreadable.ts";
import { openEnvelope, parseEvent } from "../../core/codex/events.ts";
import { advance, inEventOrder, startTurn, type Turn } from "../../core/codex/turn.ts";

export function readTranscript(jsonl: string) {
  const [header = "", ...lines] = jsonl.trimEnd().split("\n");
  const session = atLine("codex", 1, () => readHeader(header));

  const turns = new Map<string, Turn>();
  for (const [index, text] of lines.entries()) {
    const line = index + 2;
    atLine("codex", line, () => {
      const entry = parseEntry(text);
      if (entry.type === "session_meta") throw unreadable("secondHeader");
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

function readHeader(header: string) {
  const session = codexSessionId(header);
  if (!session) throw unreadable("noHeader");
  return session;
}

function readEvent(turns: Map<string, Turn>, session: string, line: number, entry: Entry) {
  const event = openEnvelope(entry["payload"]);
  if (!event) return;
  if (event.threadId !== undefined && event.threadId !== session) throw unreadable("otherSession");

  const turn = turns.get(event.turnId) ?? startTurn(turns.size + 1, line);
  turns.set(event.turnId, turn);
  if (turn.state !== "interrupted")
    advance(turn, parseEvent(event.fields, line, entry["timestamp"]));
}

// A standalone /compact occupies a turn in Codex but adds no conversation Records.
function hasConversation(turn: Turn) {
  return turn.state !== "complete" || turn.records.length > 0;
}
