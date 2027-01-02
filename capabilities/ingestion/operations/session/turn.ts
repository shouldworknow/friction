import * as Schema from "effect/Schema";
import type { CapturedRecord } from "./content.ts";

/** The line of the transcript that says something happened, and when it did if that was kept. */
export type LineAndTime = { line: number; timestamp?: string };

export type Action = Extract<CapturedRecord, { kind: "action" }>;
export type Feedback = Omit<Extract<CapturedRecord, { kind: "feedback" }>, "actionPosition"> & {
  action: Action;
};
export type TurnRecord = Exclude<CapturedRecord, { kind: "feedback" | "omission" }> | Feedback;

/** A turn as the session shows it, with its Records in the order to save them. */
export type SessionTurn = {
  number: number;
  line: number;
  state: "active" | "interrupted" | "complete";
  records: TurnRecord[];
};

const string = Schema.decodeUnknownSync(Schema.String);

export function lineAndTime(line: number, timestamp: string | undefined): LineAndTime {
  return timestamp === undefined ? { line } : { line, timestamp };
}

export function writtenTime(timestamp: unknown) {
  return timestamp == null ? undefined : new Date(string(timestamp)).toISOString();
}

// An unfinished turn can still complete, unless a later one already has.
export function splitAfterLastComplete(turns: SessionTurn[]) {
  const end = turns.findLastIndex((turn) => turn.state === "complete") + 1;
  return { settled: turns.slice(0, end), pending: turns.slice(end) };
}

export function captureRecords(turns: SessionTurn[]) {
  const records: CapturedRecord[] = [];
  for (const turn of turns) {
    if (turn.state === "complete") appendTurn(records, turn);
    else
      records.push({ kind: "omission", turn: turn.number, line: turn.line, reason: "interrupted" });
  }
  return records;
}

function appendTurn(records: CapturedRecord[], turn: SessionTurn) {
  const positions = new Map<Action, number>();
  for (const record of turn.records) {
    if (record.kind === "action") positions.set(record, records.length + 1);
    if (record.kind !== "feedback") {
      records.push(record);
      continue;
    }

    const { action, ...feedback } = record;
    const actionPosition = positions.get(action);
    if (!actionPosition) throw new Error("Missing Action for Feedback.");
    records.push({ ...feedback, actionPosition });
  }
}
