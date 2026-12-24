import { Match } from "effect";
import { messageContent, type CapturedRecord } from "./content.ts";
import { moment, type Moment, type TurnEvent } from "./events.ts";
import { UnreadableLine } from "./unreadable.ts";

export type Action = Extract<CapturedRecord, { kind: "action" }>;
type Feedback = Omit<Extract<CapturedRecord, { kind: "feedback" }>, "actionPosition"> & {
  action: Action;
};
export type TurnRecord = Exclude<CapturedRecord, { kind: "feedback" | "omission" }> | Feedback;

export type Turn = {
  number: number;
  line: number;
  state: "active" | "interrupted" | "complete";
  records: TurnRecord[];
  openCalls: Map<string, Moment>;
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
  if (turn.state === "complete") throw new UnreadableLine("turnEnded");

  Match.value(event).pipe(
    Match.discriminatorsExhaustive("type")({
      requested: ({ at, text }) => {
        turn.records.push({ ...at, turn: turn.number, kind: "request", ...messageContent(text) });
      },
      replied: (reply) => recordReply(turn, reply),
      callStarted: ({ id, at }) => {
        turn.openCalls.set(id, at);
      },
      callCompleted: (call) => recordCall(turn, call),
      compacted: () => {
        turn.compacted = true;
      },
      finished: (finish) => finishTurn(turn, finish),
      unrecorded: () => undefined,
    }),
  );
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

  const calledAt = moment(start?.line ?? call.at.line, call.startedAt ?? start?.timestamp);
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
  if (isEmpty && !turn.compacted) throw new UnreadableLine("emptyTurn");
  if (!isEmpty && answer != null) recordAnswer(turn, at, answer);
}

// Codex repeats the final answer when a turn ends. Record it only if it's new.
function recordAnswer(turn: Turn, at: Moment, answer: unknown) {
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
