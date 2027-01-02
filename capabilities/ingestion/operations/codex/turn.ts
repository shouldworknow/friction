import { messageContent } from "../session/content.ts";
import {
  lineAndTime,
  type Action,
  type Feedback,
  type LineAndTime,
  type SessionTurn,
  type TurnRecord,
} from "../session/turn.ts";
import { unreadable } from "../session/unreadable.ts";
import type { TurnEvent } from "./events.ts";

export type Turn = SessionTurn & {
  openCalls: Map<string, LineAndTime>;
  compacted: boolean;
  unstatedReply?: { record: TurnRecord; text: string };
};

export function startTurn(number: number, line: number): Turn {
  return { number, line, state: "active", records: [], openCalls: new Map(), compacted: false };
}

type EventOf<Type extends TurnEvent["type"]> = Extract<TurnEvent, { type: Type }>;

export function advance(turn: Turn, event: TurnEvent) {
  if (event.type === "aborted") {
    turn.state = "interrupted";
    return;
  }
  if (turn.state === "complete") throw unreadable("turnEnded");

  switch (event.type) {
    case "requested":
      recordRequest(turn, event);
      break;
    case "replied":
      recordReply(turn, event);
      break;
    case "callStarted":
      turn.openCalls.set(event.id, event.at);
      break;
    case "callCompleted":
      recordCall(turn, event);
      break;
    case "compacted":
      turn.compacted = true;
      break;
    case "finished":
      finishTurn(turn, event);
      break;
    case "unrecorded":
      break;
  }
}

function recordRequest(turn: Turn, { at, text }: EventOf<"requested">) {
  turn.records.push({ ...at, turn: turn.number, kind: "request", ...messageContent(text) });
}

function recordReply(turn: Turn, { at, text, phase }: EventOf<"replied">) {
  const record: TurnRecord = {
    ...at,
    turn: turn.number,
    kind: "agent",
    phase: phase === "final" ? "final" : "intermediate",
    ...messageContent(text),
  };
  turn.records.push(record);
  if (phase === "unstated") turn.unstatedReply = { record, text };
}

function recordCall(turn: Turn, call: EventOf<"callCompleted">) {
  const start = call.id === undefined ? undefined : turn.openCalls.get(call.id);
  if (call.id !== undefined) turn.openCalls.delete(call.id);

  const calledAt = lineAndTime(start?.line ?? call.at.line, call.startedAt ?? start?.timestamp);
  const action: Action = { ...calledAt, turn: turn.number, kind: "action", ...call.action };
  const feedback: Feedback = {
    ...call.at,
    turn: turn.number,
    kind: "feedback",
    action,
    ...call.feedback,
  };
  turn.records.push(action, feedback);
}

function finishTurn(turn: Turn, { at, answer }: EventOf<"finished">) {
  const hasUnansweredCall = turn.openCalls.size > 0;
  if (hasUnansweredCall) {
    turn.state = "interrupted";
    return;
  }

  turn.state = "complete";
  const isEmpty = turn.records.length === 0;
  if (isEmpty && !turn.compacted) throw unreadable("emptyTurn");
  if (!isEmpty && answer != null) recordAnswer(turn, at, answer);
}

// Codex repeats the final answer when a turn ends. Record it only if it's new.
function recordAnswer(turn: Turn, at: LineAndTime, answer: unknown) {
  const last = turn.records.at(-1);
  if (last?.kind === "agent" && last.phase === "final") return;

  const { record: unstated, text } = turn.unstatedReply ?? {};
  if (last?.kind === "agent" && last === unstated && text === answer) {
    last.phase = "final";
    return;
  }
  turn.records.push({
    ...at,
    turn: turn.number,
    kind: "agent",
    phase: "final",
    ...messageContent(answer),
  });
}

// Records without a time stay where the transcript has them, and others move only
// between them. Feedback never comes before its Action, even if the clock was wrong.
export function inEventOrder(records: TurnRecord[]) {
  const ordered: TurnRecord[] = [];
  for (const record of records.toSorted((a, b) => a.line - b.line)) {
    const previous = ordered.findLastIndex((earlier) => !happenedAfter(earlier, record));
    ordered.splice(previous + 1, 0, record);
  }
  return ordered;
}

function happenedAfter(a: TurnRecord, b: TurnRecord) {
  const [timeOfA, timeOfB] = [eventTime(a), eventTime(b)];
  return timeOfA !== undefined && timeOfB !== undefined && timeOfA > timeOfB;
}

function eventTime(record: TurnRecord) {
  if (!record.timestamp) return undefined;
  const time = Date.parse(record.timestamp);
  if (record.kind !== "feedback" || !record.action.timestamp) return time;
  return Math.max(time, Date.parse(record.action.timestamp));
}
