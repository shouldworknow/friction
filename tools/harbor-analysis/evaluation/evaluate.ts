import { Schema } from "effect";
import { createHash } from "node:crypto";
import { findRecord, validateAnalysis, type AnalysisResult } from "@friction/analysis";
import { harbor } from "../harbor.ts";
import { rubric } from "./criteria.ts";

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
const source = { ref: text, quote: text };
const Discovery = Schema.Union([
  Schema.Struct({
    ...assessment,
    status: Schema.Literals(["found", "partial"]),
    source: Schema.Struct(source),
  }),
  Schema.Struct({ ...assessment, status: Schema.Literal("missed"), source: Schema.Null }),
]);
const ReportedCount = Schema.NullOr(
  Schema.Struct({
    ...source,
    value: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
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
  support: Assessment,
});

function candidateText(analysis: AnalysisResult, ref: string) {
  const match = /^F([1-9]\d*)(?:\.C([1-9]\d*))?$/.exec(ref);
  const finding = analysis.findings[Number(match?.[1]) - 1];
  const claim = match?.[2];
  const statement = claim ? finding?.claims[Number(claim) - 1]?.statement : finding?.title;
  if (!statement) throw new Error("Unknown candidate reference: " + ref);
  return statement;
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
  const statement = candidateText(analysis, ref);
  let start = statement.indexOf(quote);
  if (start === -1) throw new Error("Quote does not occur in " + ref);
  if (value === undefined) return;

  // Match whole tokens in the original text so a quote can't trim "13" to "3".
  const tokens = statement.matchAll(/(?<![\w-]|\d[.,])(?:\d+|[a-z]+)(?!\w|[.,]\d)/gi);
  const matches = [...tokens].filter(
    ([token]) => token === String(value) || token.toLowerCase() === words[value],
  );
  while (start !== -1) {
    const end = start + quote.length;
    if (matches.some((token) => token.index >= start && token.index + token[0].length <= end))
      return;
    start = statement.indexOf(quote, start + 1);
  }
  throw new Error(`Count ${value} does not occur in the quote from ${ref}`);
}

function checkReferences(analysis: AnalysisResult, { reason, evidence }: typeof Assessment.Type) {
  for (const [ref] of reason.matchAll(/\bF\d+(?:\.C\d+)?\b/g)) candidateText(analysis, ref);
  const records = reason.match(/\b(?:D\d+|R\d+\.[A-Z]+(?:\d+-\d+)?)\b/g) ?? [];
  for (const ref of [...evidence, ...records]) {
    if (findRecord(harbor.records, ref) === undefined)
      throw new Error(`Unknown evaluator reference: ${ref}`);
  }
}

export function evaluate(candidate: unknown, judgment: unknown) {
  const { id, analysis } = packet(candidate);
  const review = Schema.decodeUnknownSync(Review)(judgment, { onExcessProperty: "error" });
  const { id: reviewId, reported, ...assessments } = review;
  if (reviewId !== id)
    throw new Error("Review belongs to a different input. Request a fresh review.");

  for (const item of Object.values(assessments)) {
    checkReferences(analysis, item);
    if ("source" in item && item.source) checkSource(analysis, item.source);
  }
  for (const count of Object.values(reported)) {
    if (count) checkSource(analysis, count);
  }

  const claims = analysis.findings.flatMap((f) => f.claims);
  return {
    review,
    findings: analysis.findings.length,
    claims: claims.length,
    citations: claims.flatMap((c) => c.evidence).length,
  };
}

export type Evaluation = ReturnType<typeof evaluate>;
