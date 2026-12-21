import { Schema } from "effect";
import { createHash } from "node:crypto";
import { findRecord, validateAnalysis, type AnalysisResult } from "@friction/analysis";
import { harbor } from "../harbor.ts";
import { assignments, reflections, rubric } from "./criteria.ts";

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

function resolveSource(analysis: AnalysisResult, ref: string) {
  const match = /^F([1-9]\d*)(?:\.C([1-9]\d*))?$/.exec(ref);
  const finding = analysis.findings[Number(match?.[1]) - 1];
  const number = match?.[2];
  const source = number
    ? finding?.claims[Number(number) - 1]
    : finding && { statement: finding.title, evidence: null };
  if (!source) throw new Error("Unknown candidate reference: " + ref);
  return source;
}

const words = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];

function checkSource(
  analysis: AnalysisResult,
  { ref, quote, value }: { ref: string; quote: string; value?: number },
) {
  const source = resolveSource(analysis, ref);
  const { statement } = source;
  let start = statement.indexOf(quote);
  if (start === -1) throw new Error("Quote does not occur in " + ref);
  if (value === undefined) return source;

  // Match whole tokens in the original text so a quote can't trim "13" to "3".
  const tokens = statement.matchAll(/(?<![\w-]|\d[.,])(?:\d+|[a-z]+)(?!\w|[.,]\d)/gi);
  const matches = [...tokens].filter(
    ([token]) => token === String(value) || token.toLowerCase() === words[value],
  );
  while (start !== -1) {
    const end = start + quote.length;
    if (matches.some((token) => token.index >= start && token.index + token[0].length <= end))
      return source;
    start = statement.indexOf(quote, start + 1);
  }
  throw new Error(`Count ${value} does not occur in the quote from ${ref}`);
}

function checkReferences(
  analysis: AnalysisResult,
  { reason, evidence }: { reason: string; evidence: readonly string[] },
) {
  for (const [ref] of reason.matchAll(/\bF\d+(?:\.C\d+)?\b/g)) resolveSource(analysis, ref);
  const records = reason.match(/\b(?:D\d+|R\d+\.[A-Z]+(?:\d+-\d+)?)\b/g) ?? [];
  for (const ref of [...evidence, ...records]) {
    if (findRecord(harbor.records, ref) === undefined)
      throw new Error(`Unknown evaluator reference: ${ref}`);
  }
}

function coverage(analysis: AnalysisResult, assertion: typeof Assertion.Type, records: string[]) {
  if (!assertion) return null;
  const { ref, quote, reason, missing } = assertion;
  const { statement, evidence: citations } = checkSource(analysis, assertion);
  checkReferences(analysis, { reason, evidence: missing });

  if (!citations) throw new Error("Expected a Claim reference: " + ref);
  const cited = records.filter((id) => citations.includes(id));
  const absent = records.filter((id) => !citations.includes(id));
  if (missing.length !== absent.length || absent.some((id) => !missing.includes(id))) {
    throw new Error(`Missing Records disagree with the citations on ${ref}`);
  }
  return { ref, quote, statement, reason, citations, cited, missing: absent };
}

function checkCounts(
  analysis: AnalysisResult,
  { reported, support }: Pick<typeof Review.Type, "reported" | "support">,
) {
  for (const count of Object.values(reported)) {
    if (count) checkSource(analysis, count);
  }

  const manual = reported.manualRuns;
  if (manual?.ref.includes(".C") && support.arithmetic?.ref !== manual.ref) {
    throw new Error("Expected arithmetic assessment for " + manual.ref);
  }
}

export function validateReview(candidate: unknown, judgment: unknown) {
  const { id, analysis } = packet(candidate);
  const review = Schema.decodeUnknownSync(Review)(judgment, { onExcessProperty: "error" });
  const { id: reviewId, reported, ...assessments } = review;
  if (reviewId !== id)
    throw new Error("Review belongs to a different input. Request a fresh review.");

  for (const item of Object.values(assessments)) {
    checkReferences(analysis, item);
    if ("source" in item && item.source) checkSource(analysis, item.source);
  }
  checkCounts(analysis, { reported, support: review.support });

  return {
    analysis,
    review,
    coverage: {
      arithmetic: coverage(analysis, review.support.arithmetic, reflections),
      commitments: coverage(analysis, review.support.commitments, assignments),
    },
  };
}
