import { redactCodexRecords } from "./redaction.ts";
import type { Detect, DisclosureCheck } from "../redaction/index.ts";
import * as Schema from "effect/Schema";
import { readCodexTranscript, type CodexSelection } from "../../integrations/codex-selection.ts";
import { parseLosslessJson } from "../../core/json.ts";
import {
  type CapturedRecord,
  actionContent,
  feedbackContent,
  messageContent,
  messageText,
} from "./content.ts";

export class CodexSourceError extends Error {}

const object = Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Unknown));
const string = Schema.decodeUnknownSync(Schema.String);
const name = Schema.decodeUnknownSync(Schema.Trimmed.check(Schema.isNonEmpty()));
const uuid = Schema.decodeUnknownSync(Schema.String.check(Schema.isUUID()));
type Fields = Record<string, unknown>;
type Location = { line: number; turn: number; timestamp?: string };
type Turn = {
  number: number;
  line: number;
  records: CapturedRecord[];
  state: "active" | "interrupted" | "complete";
  compacted?: true;
  unphased?: { line: number; text: string };
  open: Map<string, Location>;
};

function finish(turn: Turn, location: Location, event: Fields) {
  if (turn.open.size) {
    turn.state = "interrupted";
    return;
  }
  turn.state = "complete";
  const last = turn.records.at(-1);
  if (!last && turn.compacted) return;
  if (!last) throw new Error();
  finishAnswer(turn, last, location, event["last_agent_message"]);
}

function finishAnswer(turn: Turn, last: CapturedRecord, location: Location, answer: unknown) {
  if (answer == null || (last.kind === "agent" && last.phase === "final")) return;
  if (last.kind === "agent" && last.line === turn.unphased?.line && turn.unphased.text === answer) {
    turn.records[turn.records.length - 1] = { ...last, phase: "final" };
    return;
  }
  turn.records.push({ ...location, kind: "agent", phase: "final", ...messageContent(answer) });
}

function locate(turn: number, line: number, ms: unknown, fallback?: unknown): Location {
  const when = ms == null ? undefined : Schema.decodeUnknownSync(Schema.Int)(ms);
  if (when !== undefined) return { turn, line, timestamp: new Date(when).toISOString() };
  if (fallback == null) return { turn, line };
  return { turn, line, timestamp: new Date(string(fallback)).toISOString() };
}

function call(turn: Turn, location: Location, event: Fields, item: Fields) {
  const id = item["id"] === undefined ? undefined : name(item["id"]);
  const start = id === undefined ? undefined : turn.open.get(id);
  if (id !== undefined) turn.open.delete(id);
  const action = locate(
    turn.number,
    start?.line ?? location.line,
    event["started_at_ms"],
    start?.timestamp,
  );
  turn.records.push({ ...action, kind: "action", ...actionContent(item) });
  turn.records.push({
    ...location,
    kind: "feedback",
    actionPosition: turn.records.length,
    ...feedbackContent(item),
  });
}

function collect(turn: Turn, line: number, event: Fields, stamp: unknown) {
  const type = event["type"];
  if (turn.state === "complete") throw new Error();
  const location = locate(turn.number, line, event["completed_at_ms"], stamp);
  if (type === "task_complete") {
    finish(turn, location, event);
    delete turn.unphased;
    return;
  }
  if (type !== "item_completed" && type !== "item_started") return;
  const item = object(event["item"]);
  if (type === "item_started") {
    if (item["type"] === "McpToolCall")
      turn.open.set(name(item["id"]), locate(turn.number, line, event["started_at_ms"], stamp));
    return;
  }
  completedItem(turn, location, event, item);
}

function completedItem(turn: Turn, location: Location, event: Fields, item: Fields) {
  switch (name(item["type"])) {
    case "ContextCompaction":
      turn.compacted = true;
      break;
    case "UserMessage":
      turn.records.push({
        ...location,
        kind: "request",
        ...messageContent(messageText(item["content"])),
      });
      break;
    case "AgentMessage": {
      const phase = item["phase"] === "final_answer" ? "final" : "intermediate";
      const text = messageText(item["content"]);
      if (item["phase"] == null) turn.unphased = { line: location.line, text };
      turn.records.push({ ...location, kind: "agent", phase, ...messageContent(text) });
      break;
    }
    case "McpToolCall":
      call(turn, location, event, item);
      break;
  }
}

function readEvent(turns: Map<string, Turn>, session: string, line: number, entry: Fields) {
  const event = object(entry["payload"]);
  if (
    !["task_started", "task_complete", "item_completed", "item_started", "turn_aborted"].includes(
      name(event["type"]),
    )
  )
    return;
  if ("thread_id" in event && uuid(event["thread_id"]).toLowerCase() !== session) throw new Error();
  const key = name(event["turn_id"]);
  const turn: Turn = turns.get(key) ?? {
    number: turns.size + 1,
    line,
    records: [],
    state: "active",
    open: new Map<string, Location>(),
  };
  turns.set(key, turn);
  if (event["type"] === "turn_aborted") turn.state = "interrupted";
  if (turn.state !== "interrupted") collect(turn, line, event, entry["timestamp"]);
}

function parse(jsonl: string) {
  const turns = new Map<string, Turn>();
  let session = "";
  for (const [index, raw] of jsonl.trimEnd().split("\n").entries()) {
    const line = index + 1;
    try {
      const entry = object(parseLosslessJson(raw));
      const type = name(entry["type"]);
      if (index === 0 && type === "session_meta") {
        session = uuid(object(entry["payload"])["id"]).toLowerCase();
        continue;
      }
      if (!session || type === "session_meta") throw new Error();
      if (type === "event_msg") readEvent(turns, session, line, entry);
    } catch {
      // Decoder failures may contain raw transcript fragments.
      throw new CodexSourceError("Invalid or unsupported Codex session at line " + line + ".");
    }
  }
  // A standalone /compact occupies a turn in Codex but adds no conversation Records.
  const conversation = [...turns.values()].filter(
    (turn) => turn.state !== "complete" || turn.records.length > 0,
  );
  return { session, turns: conversation };
}

// Missing times anchor the sequence. Sort only consecutive dated events, keeping
// transcript order for ties. Never allow clock skew to reverse a call and reply.
function ordered(records: CapturedRecord[]) {
  const result: CapturedRecord[] = [];
  const dated: { record: CapturedRecord; time: number }[] = [];
  function flush() {
    for (const { record } of dated.toSorted((a, b) => a.time - b.time)) result.push(record);
    dated.length = 0;
  }
  for (const record of records.toSorted((a, b) => a.line - b.line)) {
    if (!record.timestamp) {
      flush();
      result.push(record);
      continue;
    }
    const actionTime =
      record.kind === "feedback" ? records[record.actionPosition - 1]?.timestamp : undefined;
    dated.push({
      record,
      time: Math.max(Date.parse(actionTime ?? record.timestamp), Date.parse(record.timestamp)),
    });
  }
  flush();
  return result;
}

function appendTurn(output: CapturedRecord[], turn: Turn) {
  const positions = new Map<CapturedRecord, number>();
  for (const record of ordered(turn.records)) {
    positions.set(record, output.length + 1);
    if (record.kind === "feedback") {
      const action = turn.records[record.actionPosition - 1];
      const position = action && positions.get(action);
      if (!position) throw new Error("Missing Action for Codex Feedback.");
      output.push({ ...record, actionPosition: position });
    } else output.push(record);
  }
}

export async function projectCodexSource(
  jsonl: string,
  detect: Detect,
  disclosure?: DisclosureCheck,
) {
  const { session, turns } = parse(jsonl);
  const last = turns.findLast((turn) => turn.state === "complete")?.number ?? 0;
  const records: CapturedRecord[] = [];
  const omittedTurns: number[] = [];
  const pendingTurns: number[] = [];
  let completedTurns = 0;
  for (const turn of turns) {
    if (turn.state === "complete") {
      completedTurns++;
      appendTurn(records, turn);
    } else if (turn.number > last) {
      pendingTurns.push(turn.number);
    } else {
      omittedTurns.push(turn.number);
      records.push({ kind: "omission", turn: turn.number, line: turn.line, reason: "interrupted" });
    }
  }
  if (!records.length) throw new CodexSourceError("No completed conversation turns to import.");
  try {
    const source = await redactCodexRecords(session, records, detect, disclosure);
    return { source, completedTurns, omittedTurns, pendingTurns };
  } catch {
    throw new CodexSourceError(
      "Credential inspection failed. Check the Kingfisher installation and retry.",
    );
  }
}

// Selection and preparation never open a database. Keep consent and the
// Workspace transaction separate from reading a live, growing transcript.
export async function prepareCodexImport(
  selection: CodexSelection,
  detect: Detect,
  disclosure: DisclosureCheck,
) {
  const projected = await projectCodexSource(
    await readCodexTranscript(selection),
    detect,
    disclosure,
  );
  const servers = new Set<string>();
  for (const record of projected.source.records) {
    if (record.kind === "action") servers.add(record.server);
  }
  return { ...projected, servers: [...servers] };
}
