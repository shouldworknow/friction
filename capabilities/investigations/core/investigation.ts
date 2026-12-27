import { AnalystName, SessionFindings } from "@friction/analysis/core";
import { SourceId } from "@friction/sources/core";
import * as Schema from "effect/Schema";

export const InvestigationId = Schema.String.check(
  Schema.isPattern(/^inv_[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/),
).pipe(Schema.brand("InvestigationId"));
export type InvestigationId = typeof InvestigationId.Type;

export const longestQuestion = 2000;
// PostgreSQL can't keep a NUL in text, and no question needs another control character.
export const plainQuestion = /^[\P{Cc}\s]*$/u;
/** What someone wants to know, in their words. */
export const Question = Schema.String.check(
  Schema.isPattern(/\S/),
  Schema.isPattern(plainQuestion),
  Schema.isMaxLength(longestQuestion),
);

const outcomes = ["finished", "timedOut", "cancelled", "failed"] as const;
/** How an Investigation ended. Only a finished one has an Analysis, which can hold no Findings. */
export type Outcome = (typeof outcomes)[number];

/** An Investigation that never ended was interrupted, unless it's still under way. */
const Progress = Schema.Literals([...outcomes, "underWay", "interrupted"]);
type Progress = typeof Progress.Type;

export function progressOf(outcome: Outcome | null, underWay: boolean): Progress {
  return outcome ?? (underWay ? "underWay" : "interrupted");
}

const count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

const about = {
  id: InvestigationId,
  /** What someone asked. Nothing when they asked for whatever helps or gets in the way. */
  question: Schema.NullOr(Schema.String),
  analyst: AnalystName,
  progress: Progress,
  startedAt: Schema.String,
  /** How many Records the analyst was given. */
  records: count,
};

/** An Investigation as a list shows it, with how many Sources it examined and Findings it has. */
export const InvestigationSummary = Schema.Struct({ ...about, sources: count, findings: count });
export type InvestigationSummary = typeof InvestigationSummary.Type;

export const Investigation = Schema.Struct({
  ...about,
  /**
   * What it examined, in order, with how many Records each Source held then. A Source may have been
   * removed since, or hold more Records.
   */
  sources: Schema.Array(Schema.Struct({ id: SourceId, records: count })),
  findings: SessionFindings,
  /** When the analyst began to check what it had found. Nothing before, or once it ended. */
  checkingSince: Schema.NullOr(Schema.String),
});
export type Investigation = typeof Investigation.Type;

/** What an Investigation says about one of its Sources. */
export const CitingFindings = Schema.Struct({
  id: InvestigationId,
  /** How many Findings it holds. */
  findings: count,
  /** The titles of those that cite the Source. */
  citing: Schema.Array(Schema.String),
});
export type CitingFindings = typeof CitingFindings.Type;
