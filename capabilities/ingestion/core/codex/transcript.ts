import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import type { StartDirectory } from "../session/directory.ts";
import { atLine, parseEntry, unreadable, type Entry } from "../session/unreadable.ts";
import { openEnvelope, parseEvent } from "./events.ts";
import { advance, inEventOrder, startTurn, type Turn } from "./turn.ts";

const isUUID = Schema.is(Schema.String.check(Schema.isUUID()));
const decodeHeader = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      type: Schema.Literal("session_meta"),
      payload: Schema.Record(Schema.String, Schema.Unknown),
    }),
  ),
);

// Each field is checked where it's read, because a session without a usable ID still started in
// a directory, and one without a directory can still be imported.
function headerFields(header: string) {
  return Option.getOrUndefined(decodeHeader(header))?.payload ?? {};
}

/** The session that the header on the first line names. */
export function codexSessionId(jsonl: string) {
  const [header = ""] = jsonl.split("\n", 1);
  const { id } = headerFields(header);
  return isUUID(id) ? id.toLowerCase() : undefined;
}

export const codexStart: StartDirectory = {
  lines: 1,
  read: (header) => {
    const { cwd } = headerFields(header);
    return typeof cwd === "string" ? cwd : undefined;
  },
};

export function parseCodexTranscript(jsonl: string) {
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
