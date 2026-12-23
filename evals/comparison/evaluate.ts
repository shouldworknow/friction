import { hash } from "node:crypto";
import { harbor } from "@friction/harbor/analysis";
import { Schema } from "effect";
import { reviewCitations } from "./citations.ts";
import { loadCase, type Experiment } from "./cases.ts";
import { summarizeRuns } from "./experiments.ts";
import { rubric } from "./rubric.ts";

const text = Schema.String.check(Schema.isPattern(/\S/));
const Claim = Schema.Struct({ statement: text, evidence: Schema.NonEmptyArray(text) });
const strict = { onExcessProperty: "error" } as const;
const readComparison = Schema.decodeUnknownSync(
  Schema.Struct({
    assessment: Schema.NonEmptyArray(Claim),
    recommendation: Schema.NullOr(Claim),
    findings: Schema.Array(Schema.Struct({ title: text, claims: Schema.NonEmptyArray(Claim) })),
  }),
  strict,
);

type Comparison = ReturnType<typeof readComparison>;
type ReviewPacket = ReturnType<typeof packet>;

function indexClaims(candidate: Comparison) {
  const claims = new Map<string, typeof Claim.Type>();

  candidate.assessment.forEach((claim, index) => claims.set(`A${index + 1}`, claim));
  if (candidate.recommendation) claims.set("R", candidate.recommendation);

  candidate.findings.forEach((finding, i) => {
    finding.claims.forEach((claim, j) => claims.set(`F${i + 1}.${j + 1}`, claim));
  });

  return claims;
}

function checkCandidate(
  claims: ReturnType<typeof indexClaims>,
  { before, after, records }: ReturnType<typeof loadCase>,
) {
  for (const [ref, { evidence }] of claims) {
    for (const id of evidence) {
      if (!Object.hasOwn(records, id)) throw new Error("Unknown Evidence reference: " + id);
    }

    if (!ref.startsWith("A")) continue;
    const citesBaseline = evidence.some((id) => Object.hasOwn(before.records, id));
    const citesAfter = evidence.some((id) => Object.hasOwn(after.records, id));
    if (!citesBaseline || !citesAfter) throw new Error(ref + " must cite both Investigations");
  }
}

export function packet(name: Experiment, value: unknown) {
  const experiment = loadCase(name);

  const candidate = readComparison(value);
  const claims = indexClaims(candidate);
  checkCandidate(claims, experiment);

  const { change, intent, questions, before, after, records } = experiment;
  const body = JSON.stringify({
    rubric,
    goal: harbor.goal,
    change,
    intent,
    questions,
    candidate,
    observations: [...before.runs, ...after.runs],
    records,
  });

  const id = hash("sha256", body).slice(0, 16);
  return {
    id,
    change,
    intent,
    outcomes: [summarizeRuns(before.runs), summarizeRuns(after.runs)],
    prompt: "Evaluation id: " + id + "\n" + body,
    claims,
    records,
    questions,
  };
}

const justification = { reason: text, evidence: Schema.NonEmptyArray(text) };

const Judgment = Schema.Union([
  Schema.Struct({
    ...justification,
    status: Schema.Literals(["sound", "partial", "misleading"]),
    source: Schema.Struct({ ref: text, quote: text }),
  }),
  Schema.Struct({ ...justification, status: Schema.Literal("missed"), source: Schema.Null }),
]);

const readReview = Schema.decodeUnknownSync(
  Schema.Struct({
    id: text,
    outcome: Judgment,
    timing: Judgment,
    discovery: Judgment,
    decision: Judgment,
    accuracy: Judgment,
    support: Judgment,
  }),
  strict,
);

function checkReferences(input: ReviewPacket, entry: typeof Judgment.Type) {
  const { source, evidence, reason } = entry;
  if (source && !input.claims.get(source.ref)?.statement.includes(source.quote)) {
    throw new Error("Cannot find reviewer quote in " + source.ref);
  }

  const mentionedClaims = reason.match(/\b(?:A\d+|F\d+\.\d+)\b/g) ?? [];
  for (const ref of mentionedClaims) {
    if (!input.claims.has(ref)) throw new Error("Unknown candidate Claim: " + ref);
  }

  const mentionedRecords =
    reason.match(/\b[BC]\.(?:R\d+\.[A-Z]+\d*|TASK|FOLLOWUP|MODEL|LIMITS)\b/g) ?? [];
  for (const ref of [...evidence, ...mentionedRecords]) {
    if (!Object.hasOwn(input.records, ref)) throw new Error("Unknown reviewer Record: " + ref);
  }
}

export function evaluate(input: ReviewPacket, value: unknown) {
  const { id, ...review } = readReview(value);
  if (id !== input.id) {
    throw new Error("Review belongs to a different input. Request a fresh review.");
  }

  for (const entry of Object.values(review)) checkReferences(input, entry);

  return {
    review,
    questions: input.questions,
    outcomes: input.outcomes,
    change: input.change,
    intent: input.intent,
    citations: reviewCitations(input),
  };
}
