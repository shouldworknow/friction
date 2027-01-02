import {
  AnalystName,
  type Difference,
  SessionFindings,
  SessionsComparison,
} from "@friction/analysis/core";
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
  analyst: AnalystName,
  progress: Progress,
  startedAt: Schema.String,
  /** How many Records the analyst was given. */
  records: count,
};
/** What someone wants to know. */
const asked = {
  kind: Schema.Literal("question"),
  /** Nothing when they asked for whatever helps or gets in the way. */
  question: Schema.NullOr(Schema.String),
};
/** What someone changed to do something about a Finding. */
const tried = { kind: Schema.Literal("comparison"), change: Schema.String };

/** Names a Finding by its Investigation, which numbers its Findings from 1. */
const FindingRef = Schema.Struct({
  investigation: InvestigationId,
  number: Schema.Int.check(Schema.isGreaterThan(0)),
});
export type FindingRef = typeof FindingRef.Type;

/** An Investigation as a list shows it, with how many Sources it examined and what came of it. */
export const InvestigationSummary = Schema.Union([
  Schema.Struct({ ...asked, ...about, sources: count, findings: count }),
  Schema.Struct({
    ...tried,
    ...about,
    sources: count,
    improvements: count,
    regressions: count,
    /** Whether the Change made no difference to the Finding. */
    unchanged: Schema.Boolean,
    /** Whether Friction can't tell what the Change did to the Finding. */
    unclear: Schema.Boolean,
  }),
]);
export type InvestigationSummary = typeof InvestigationSummary.Type;

const inFull = {
  ...about,
  /** When the analyst began to check what it had found. Nothing before, or once it ended. */
  checkingSince: Schema.NullOr(Schema.String),
};
/** With how many Records it held then. It may have been removed since, or hold more. */
const examined = { id: SourceId, records: count };

/** An Investigation that looks for Findings in its Sources, which are in order. */
export const QuestionInvestigation = Schema.Struct({
  ...asked,
  ...inFull,
  sources: Schema.Array(Schema.Struct(examined)),
  findings: SessionFindings,
});
export type QuestionInvestigation = typeof QuestionInvestigation.Type;

/** An Investigation that checks what a Change did to a Finding, against a Baseline. */
const Comparison = Schema.Struct({
  ...tried,
  ...inFull,
  /** The Finding it checks. Nothing once that was deleted. */
  finding: Schema.NullOr(FindingRef),
  /** In order. Those from before the Change are its Baseline. */
  sources: Schema.Array(Schema.Struct({ ...examined, afterChange: Schema.Boolean })),
  /** How many Sources of the Baseline had been removed before it started. */
  baselineRemoved: count,
  /** Nothing unless it finished. */
  result: Schema.NullOr(SessionsComparison),
});
export type Comparison = typeof Comparison.Type;

/** What someone wants to know is either a question or what a Change did. */
export const Investigation = Schema.Union([QuestionInvestigation, Comparison]);
export type Investigation = typeof Investigation.Type;

/** What a list would show of an Investigation. There, SQL counts the same from what was saved. */
export function summaryOf(investigation: Investigation): InvestigationSummary {
  const { id, analyst, progress, startedAt, records } = investigation;
  const sources = investigation.sources.length;
  const summary = { id, analyst, progress, startedAt, records, sources };
  if (investigation.kind === "question") {
    const { kind, question, findings } = investigation;
    return { kind, ...summary, question, findings: findings.length };
  }
  const { kind, change, result } = investigation;
  const differences = result ? [result.finding, ...result.others] : [];
  const counted = (effect: Difference["effect"]) =>
    differences.filter((difference) => difference.effect === effect).length;
  return {
    kind,
    ...summary,
    change,
    improvements: counted("improvement"),
    regressions: counted("regression"),
    unchanged: counted("unchanged") > 0,
    unclear: counted("unclear") > 0,
  };
}

/** What an Investigation says about one of its Sources. */
export const CitingFindings = Schema.Struct({
  id: InvestigationId,
  /** How many Findings it holds. */
  findings: count,
  /** The titles of those that cite the Source. */
  citing: Schema.Array(Schema.String),
});
export type CitingFindings = typeof CitingFindings.Type;
