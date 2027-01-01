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
