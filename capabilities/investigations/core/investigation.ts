import { AnalystName, SessionFindings, SessionsComparison } from "@friction/analysis/core";
import { SourceId } from "@friction/sources/core";
import * as Schema from "effect/Schema";

export const InvestigationId = Schema.String.check(
  Schema.isPattern(/^inv_[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/),
).pipe(Schema.brand("InvestigationId"));
export type InvestigationId = typeof InvestigationId.Type;

export const longestQuestion = 2000;
// PostgreSQL can't keep a NUL in text, and nobody needs another control character here.
export const plainQuestion = /^[\P{Cc}\s]*$/u;
const inTheirWords = Schema.String.check(
  Schema.isPattern(/\S/),
  Schema.isPattern(plainQuestion),
  Schema.isMaxLength(longestQuestion),
);
/** What someone wants to know, in their words. */
export const Question = inTheirWords;
/** What someone changed, in their words. */
export const Change = inTheirWords;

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

/** Names a Finding by its Investigation, which numbers its Findings from 1. */
const FindingRef = Schema.Struct({
  investigation: InvestigationId,
  number: Schema.Int.check(Schema.isGreaterThan(0)),
});
export type FindingRef = typeof FindingRef.Type;

/** An Investigation as a list shows it, with how many Sources it examined and Findings it has. */
export const InvestigationSummary = Schema.Struct({
  ...about,
  sources: count,
  findings: count,
  /** What it checks and how that went, if it's a Comparison. */
  comparison: Schema.NullOr(
    Schema.Struct({
      change: Schema.String,
      improvements: count,
      regressions: count,
      /** Whether the Change made no difference to the Finding. */
      unchanged: Schema.Boolean,
      /** Whether Friction can't tell what the Change did to the Finding. */
      unclear: Schema.Boolean,
    }),
  ),
});
export type InvestigationSummary = typeof InvestigationSummary.Type;

const Comparison = Schema.Struct({
  change: Schema.String,
  /** The Finding it checks. Nothing once that was deleted. */
  finding: Schema.NullOr(FindingRef),
  /** How many Sources of the Baseline had been removed before it started. */
  baselineRemoved: count,
  /** Nothing unless it finished. */
  result: Schema.NullOr(SessionsComparison),
});

export const Investigation = Schema.Struct({
  ...about,
  /**
   * What it examined, in order, with how many Records each Source held then. A Source may have been
   * removed since, or hold more Records.
   */
  sources: Schema.Array(
    Schema.Struct({
      id: SourceId,
      records: count,
      /** In a Comparison, whether it comes from after the Change. The others are its Baseline. */
      afterChange: Schema.Boolean,
    }),
  ),
  /** Empty for a Comparison, which has a result instead. */
  findings: SessionFindings,
  /** What a Change did to a Finding, if that's what someone wanted to know. */
  comparison: Schema.NullOr(Comparison),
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
