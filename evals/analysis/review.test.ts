import { expect, test } from "vite-plus/test";
import { harbor } from "@friction/harbor/analysis";
import sample from "@friction/harbor/sample.json" with { type: "json" };
import original from "./cases/original.json" with { type: "json" };
import originalReview from "./cases/original.review.json" with { type: "json" };
import sonnet from "./cases/sonnet.json" with { type: "json" };
import { evaluationPrompt, validateReview } from "./review.ts";
import { assessed, candidate, emptyReview, forecast } from "./testing.ts";

const prompt = evaluationPrompt(sample);
const [instructions] = prompt.split("CANDIDATE");

test("the reviewer gets the Goal, every Record and the Analysis", () => {
  expect(prompt).toContain(harbor.goal);
  expect(prompt).toContain(JSON.stringify(harbor.records));
  expect(prompt).toContain(JSON.stringify(sample));
});

test("the reviewer isn't told which model wrote the Analysis", () => {
  expect(prompt).not.toMatch(/codex|sonnet|claude/i);
});

test("the instructions name the discoveries without giving away a reference count", () => {
  expect(instructions).toContain("commitments");
  expect(instructions).toContain("retrieval");
  expect(instructions).not.toContain("142");
});

test("an incomplete Analysis can't be sent for review", () => {
  expect(() => evaluationPrompt({ findings: [{ title: "Bad", claims: [] }] })).toThrow(/claims/);
});

const review = emptyReview(candidate);

test("a review with unexpected fields is rejected", () => {
  expect(() => validateReview(candidate, { ...review, score: 1 })).toThrow(/score/);
});

test("a review belongs to the exact citations it was written for", () => {
  expect(() => validateReview(sample, originalReview)).toThrow(/different input/);
});

test("an Analysis without Findings can miss every discovery", () => {
  const empty = { findings: [] };
  expect(validateReview(empty, emptyReview(empty)).analysis).toEqual(empty);
});

function reviewAmbiguity(source: { ref: string; quote: string } | null) {
  const ambiguity = { ...assessed, status: "partial", source };
  return validateReview(candidate, { ...review, ambiguity }).review.ambiguity.source;
}

test("a discovery can quote the title of a Finding", () => {
  const title = { ref: "F1", quote: "Uncertain forecast" };
  expect(reviewAmbiguity(title)).toEqual(title);
});

test("a discovery needs a source", () => {
  expect(() => reviewAmbiguity(null)).toThrow(/source/);
});

test("a discovery can't quote a Claim that doesn't exist", () => {
  expect(() => reviewAmbiguity({ ref: "F1.C2", quote: "Eight points" })).toThrow("F1.C2");
});

test("a discovery can't quote text from elsewhere in the Finding", () => {
  expect(() => reviewAmbiguity({ ref: "F1", quote: "Eight points" })).toThrow(/quote/i);
});

test("a reviewer can't cite an unknown Record as evidence", () => {
  const accuracy = { ...assessed, evidence: ["R6.PLAN"] };
  expect(() => validateReview(candidate, { ...review, accuracy })).toThrow("R6.PLAN");
});

const discoveries = [
  "ambiguity",
  "communication",
  "exception",
  "commitments",
  "retrieval",
] as const;

test.each(discoveries)("the source of %s has to be in the Analysis", (discovery) => {
  const found = { ...assessed, status: "found", source: { ref: "F1.C1", quote: "Nine points" } };
  expect(() => validateReview(candidate, { ...review, [discovery]: found })).toThrow(/quote/i);
});

test.each([...discoveries, "accuracy", "significance", "support"] as const)(
  "the reason for %s can't mention an unknown Record",
  (criterion) => {
    const judged = { ...review[criterion], reason: "See R8.PLAN." };
    expect(() => validateReview(candidate, { ...review, [criterion]: judged })).toThrow("R8.PLAN");
  },
);

test.each(["F1.C2", "R8.PLAN", "D999", "R2.L999-1000"])(
  "a reason can't mention %s, which doesn't exist",
  (ref) => {
    const accuracy = { ...assessed, reason: `See ${ref}.` };
    expect(() => validateReview(candidate, { ...review, accuracy })).toThrow(ref);
  },
);

type Count = { ref: string; quote: string; value: number };

function extractCount(analysis: unknown, count: Count) {
  const blank = emptyReview(analysis);
  const reported = { ...blank.reported, inProgressPoints: count };
  return validateReview(analysis, { ...blank, reported }).review.reported.inProgressPoints;
}

test("a count can be quoted in words", () => {
  const count = { ref: "F1.C1", quote: "Eight points", value: 8 };
  expect(extractCount(candidate, count)).toEqual(count);
});

test("a count has to appear in its quote", () => {
  const count = { ref: "F1.C1", quote: "Eight points", value: 4 };
  expect(() => extractCount(candidate, count)).toThrow(/Count 4/);
});

test.each([
  [8, "13 points"],
  [3, "3 points"],
  [3, "13 points"],
])("%i can't be extracted by quoting “%s” from a Claim of 13 points", (value, quote) => {
  expect(() => extractCount(sonnet, { ref: "F4.C1", quote, value })).toThrow(/count/i);
});

test("a quote that first occurs inside a larger number can match a later occurrence", () => {
  const title = "18 points planned, including 8 points";
  const count = { ref: "F1", quote: "8 points", value: 8 };
  expect(extractCount({ findings: [{ title, claims: [forecast] }] }, count)).toEqual(count);
});

test.each(["2.8 points planned", "8.5 points planned", "PLT-8 planned"])(
  "8 can't be extracted from “%s”",
  (title) => {
    const count = { ref: "F1", quote: title, value: 8 };
    const analysis = { findings: [{ title, claims: [forecast] }] };
    expect(() => extractCount(analysis, count)).toThrow(/Count 8/);
  },
);

const everyReflection = ["R1.REF", "R2.REF", "R3.REF", "R4.REF", "R5.REF"];

function reviewArithmetic({
  ref = "F1.C1",
  quote = "Eight points",
  missing = everyReflection,
}: {
  ref?: string;
  quote?: string;
  missing?: string[];
}) {
  const arithmetic = { ref, quote, missing, reason: "Check every reflection." };
  const support = { ...review.support, arithmetic };
  return validateReview(candidate, { ...review, support }).coverage.arithmetic;
}

test("missing Records can be listed in any order", () => {
  expect(reviewArithmetic({ missing: everyReflection.toReversed() })).toMatchObject({
    cited: [],
    missing: everyReflection,
  });
});

test("coverage is assessed on a Claim, not a title", () => {
  expect(() => reviewArithmetic({ ref: "F1", quote: "Uncertain forecast" })).toThrow(/Claim/);
});

test("coverage quotes the Claim it assesses", () => {
  expect(() => reviewArithmetic({ quote: "Uncertain forecast" })).toThrow(/quote/i);
});

test("a reviewer can't report an unknown Record as missing", () => {
  expect(() => reviewArithmetic({ missing: [...everyReflection, "R7.REF"] })).toThrow("R7.REF");
});

test("listing one missing Record twice doesn't stand in for another", () => {
  const missing = ["R1.REF", "R1.REF", "R2.REF", "R3.REF", "R4.REF"];
  expect(() => reviewArithmetic({ missing })).toThrow(/F1.C1/);
});

test("a reviewer who extracts manual arithmetic from a Claim must check its citations", () => {
  const support = { ...originalReview.support, arithmetic: null };
  expect(() => validateReview(original, { ...originalReview, support })).toThrow(
    /arithmetic.*F1.C1/i,
  );
});

test("checking another Claim's citations doesn't cover the one that states manual arithmetic", () => {
  const arithmetic = {
    ...originalReview.support.arithmetic,
    ref: "F1.C2",
    quote: "All five actors later said they counted full estimates",
    missing: [],
  };
  const support = { ...originalReview.support, arithmetic };
  expect(() => validateReview(original, { ...originalReview, support })).toThrow(
    /arithmetic.*F1.C1/i,
  );
});
