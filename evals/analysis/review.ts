import { Schema } from "effect";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { validateAnalysis } from "@friction/analysis";
import { harbor } from "@friction/harbor/analysis";
import { checkRecordsExist } from "../records.ts";
import { assignments, reflections, rubric } from "./criteria.ts";
import {
  checkQuotedCount,
  findPassage,
  quotedPassage,
  passagesOf,
  type Passages,
} from "./passages.ts";

function packet(candidate: unknown) {
  const analysis = validateAnalysis(candidate, harbor.records);
  const body = [
    rubric,
    harbor.brief,
    harbor.goal,
    harbor.recordGuide,
    "CANDIDATE",
    JSON.stringify(analysis),
    "RECORDS",
    JSON.stringify(harbor.records),
  ].join("\n\n");
  const id = createHash("sha256").update(body).digest("hex").slice(0, 16);
  return { id, analysis, prompt: `Evaluation id: ${id}\n\n${body}` };
}

export function evaluationPrompt(candidate: unknown) {
  return packet(candidate).prompt;
}

const text = Schema.String.check(Schema.isPattern(/\S/));
const assessment = { reason: text, evidence: Schema.NonEmptyArray(text) };
const Assessment = Schema.Struct(assessment);
const sourceFields = { ref: text, quote: text };

const Discovery = Schema.Union([
  Schema.Struct({
    ...assessment,
    status: Schema.Literals(["found", "partial"]),
    source: Schema.Struct(sourceFields),
  }),
  Schema.Struct({ ...assessment, status: Schema.Literal("missed"), source: Schema.Null }),
]);

const ReportedCount = Schema.NullOr(
  Schema.Struct({
    ...sourceFields,
    value: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  }),
);
export type Count = typeof ReportedCount.Type;

const Assertion = Schema.NullOr(
  Schema.Struct({
    ...sourceFields,
    reason: text,
    missing: Schema.Array(text),
  }),
);

const Review = Schema.Struct({
  id: Schema.String,
  ambiguity: Discovery,
  communication: Discovery,
  exception: Discovery,
  commitments: Discovery,
  retrieval: Discovery,
  reported: Schema.Struct({
    reads: ReportedCount,
    exhaustiveRuns: ReportedCount,
    inProgressPoints: ReportedCount,
    manualRuns: ReportedCount,
  }),
  accuracy: Assessment,
  significance: Assessment,
  support: Schema.Struct({ ...assessment, arithmetic: Assertion, commitments: Assertion }),
});

const readReview = Schema.decodeUnknownSync(Review, { onExcessProperty: "error" });

type Reason = { reason: string; evidence: readonly string[] };

function checkReferences(passages: Passages, { reason, evidence }: Reason) {
  const mentionedPassages = reason.match(/\bF\d+(?:\.C\d+)?\b/g) ?? [];
  for (const ref of mentionedPassages) findPassage(passages, ref);

  const mentionedRecords = reason.match(/\b(?:D\d+|R\d+\.[A-Z]+(?:\d+-\d+)?)\b/g) ?? [];
  checkRecordsExist(harbor.records, [...evidence, ...mentionedRecords], "evaluator reference");
}

function checkCounts(passages: Passages, { reported, support }: typeof Review.Type) {
  for (const count of Object.values(reported)) {
    if (count) checkQuotedCount(passages, count);
  }

  const { manualRuns } = reported;
  const statedInClaim = manualRuns && findPassage(passages, manualRuns.ref).evidence;
  if (statedInClaim && support.arithmetic?.ref !== manualRuns.ref) {
    throw new Error(`Expected arithmetic assessment for ${manualRuns.ref}`);
  }
}

function coverage(passages: Passages, assertion: typeof Assertion.Type, required: string[]) {
  if (!assertion) return null;
  const { ref, quote, reason, missing: reportedMissing } = assertion;
  const { evidence } = quotedPassage(passages, assertion);
  checkReferences(passages, { reason, evidence: reportedMissing });
  if (!evidence) throw new Error(`Expected a Claim reference: ${ref}`);

  const cited = required.filter((id) => evidence.includes(id));
  const missing = required.filter((id) => !evidence.includes(id));
  if (!isDeepStrictEqual(reportedMissing.toSorted(), missing.toSorted())) {
    throw new Error(`Missing Records disagree with the citations on ${ref}`);
  }
  return { ref, quote, reason, cited, missing };
}

export function validateReview(candidate: unknown, judgment: unknown) {
  const { id, analysis } = packet(candidate);
  const review = readReview(judgment);
  if (review.id !== id) {
    throw new Error("Review belongs to a different input. Request a fresh review.");
  }

  const passages = passagesOf(analysis);
  const { ambiguity, communication, exception, commitments, retrieval } = review;
  for (const discovery of [ambiguity, communication, exception, commitments, retrieval]) {
    checkReferences(passages, discovery);
    if (discovery.source) quotedPassage(passages, discovery.source);
  }

  const { accuracy, significance, support } = review;
  for (const assessed of [accuracy, significance, support]) checkReferences(passages, assessed);
  checkCounts(passages, review);

  return {
    analysis,
    review,
    coverage: {
      arithmetic: coverage(passages, support.arithmetic, reflections),
      commitments: coverage(passages, support.commitments, assignments),
    },
  };
}
