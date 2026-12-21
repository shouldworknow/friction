import { expect, test } from "vite-plus/test";
import { harbor } from "../harbor.ts";
import sample from "../sample.json" with { type: "json" };
import curatedReview from "./cases/curated.review.json" with { type: "json" };
import original from "./cases/original.json" with { type: "json" };
import originalReview from "./cases/original.review.json" with { type: "json" };
import sonnet from "./cases/sonnet.json" with { type: "json" };
import { baseline } from "./criteria.ts";
import { evaluate, evaluationPrompt } from "./evaluate.ts";

test("the reviewer gets one anonymous Analysis and the Investigation context, without reference counts", () => {
  const prompt = evaluationPrompt(sample);
  expect(prompt).toContain(harbor.goal);
  expect(prompt).toContain(JSON.stringify(harbor.records));
  expect(prompt).toContain(JSON.stringify(sample));
  expect(prompt).not.toMatch(/codex|sonnet|claude/i);
  const instructions = prompt.split("CANDIDATE")[0]!;
  expect(instructions).toContain("commitments");
  expect(instructions).toContain("retrieval");
  expect(instructions).not.toContain("142");
});

const candidate = {
  findings: [
    {
      title: "Uncertain forecast",
      claims: [{ statement: "Eight points of work underway.", evidence: ["R4.PLAN"] }],
    },
  ],
};
const note = { reason: "See the handoff.", evidence: ["R4.PLAN"] };
const missed = { ...note, status: "missed", source: null };
const source = { ref: "F1.C1", quote: "Eight points" };
function reviewFor(input: unknown) {
  return {
    id: evaluationPrompt(input).split("\n")[0]!.slice("Evaluation id: ".length),
    ambiguity: missed,
    communication: missed,
    exception: missed,
    commitments: missed,
    retrieval: missed,
    reported: { reads: null, exhaustiveRuns: null, inProgressPoints: null, manualRuns: null },
    accuracy: note,
    significance: note,
    support: note,
  };
}

test("an empty Analysis can miss everything but cannot receive discovery credit", () => {
  const empty = { findings: [] };
  const review = reviewFor(empty);
  expect(evaluate(empty, review).findings).toBe(0);
  expect(() =>
    evaluate(empty, { ...review, ambiguity: { ...missed, status: "found", source } }),
  ).toThrow("F1.C1");
});

test("positive discovery must quote the specified Claim or title", () => {
  const review = reviewFor(candidate);
  const ambiguity = {
    ...note,
    status: "partial",
    source: { ref: "F1", quote: "Uncertain forecast" },
  };
  expect(evaluate(candidate, { ...review, ambiguity }).review.ambiguity).toEqual(ambiguity);
  expect(() =>
    evaluate(candidate, { ...review, ambiguity: { ...ambiguity, source: null } }),
  ).toThrow(/source/);
  expect(() =>
    evaluate(candidate, {
      ...review,
      ambiguity: { ...ambiguity, source: { ref: "F1", quote: "Eight points" } },
    }),
  ).toThrow(/quote/i);
});

test("the extracted count has to appear in the quoted text, including at the quote boundaries", () => {
  const review = reviewFor(candidate);
  const reported = { ...review.reported, inProgressPoints: { ...source, value: 8 } };
  expect(evaluate(candidate, { ...review, reported }).review.reported).toEqual(reported);
  expect(() =>
    evaluate(candidate, {
      ...review,
      reported: { ...reported, inProgressPoints: { ...source, value: 4 } },
    }),
  ).toThrow(/4/);
});

test.each([
  [8, "13 points"],
  [3, "3 points"],
  [3, "13 points"],
])("rejects %i extracted from %s in the original 13-point Claim", (value, quote) => {
  const review = reviewFor(sonnet);
  const reported = { ...review.reported, inProgressPoints: { value, quote, ref: "F4.C1" } };
  expect(() => evaluate(sonnet, { ...review, reported })).toThrow(/count/i);
});

test("rejects unknown Records, invented Claims in reasons and unexpected fields", () => {
  const review = reviewFor(candidate);
  expect(() =>
    evaluate(candidate, { ...review, accuracy: { ...note, evidence: ["R6.PLAN"] } }),
  ).toThrow("R6.PLAN");
  expect(() =>
    evaluate(candidate, { ...review, significance: { ...note, reason: "See F1.C2." } }),
  ).toThrow("F1.C2");
  expect(() => evaluate(candidate, { ...review, score: 1 })).toThrow(/score/);
  expect(() => evaluationPrompt({ findings: [{ title: "Bad", claims: [] }] })).toThrow(/claims/);
});

test("curation changes only the six citations and invalidates the original review", () => {
  const before = evaluate(original, originalReview);
  const after = evaluate(sample, curatedReview);
  expect(() => evaluate(sample, originalReview)).toThrow(/different input/);
  const copy = structuredClone(sample);
  const additions = ["R4.REF", "R1.L74-75", "R2.L74-75", "R3.L72-73", "R4.L74-75", "R5.L64-65"];
  for (const finding of copy.findings.slice(0, 2)) {
    const claim = finding.claims[0]!;
    claim.evidence = claim.evidence.filter((id) => !additions.includes(id));
  }
  expect(copy).toEqual(original);
  expect(after.citations - before.citations).toBe(6);
  expect(before.review.support.evidence).toEqual(expect.arrayContaining(additions));
  for (const key of [
    "ambiguity",
    "communication",
    "exception",
    "commitments",
    "retrieval",
  ] as const) {
    expect(before.review[key].status).toBe("found");
    expect(after.review[key].status).toBe("found");
  }
  expect(after.review.reported).toMatchObject({
    reads: null,
    exhaustiveRuns: null,
    inProgressPoints: { value: 8 },
    manualRuns: { value: 4 },
  });
  for (const key of ["reads", "exhaustiveRuns", "inProgressPoints", "manualRuns"] as const) {
    expect(before.review.reported[key]?.value).toBe(after.review.reported[key]?.value);
  }
});

test("the Harbor baseline counts calls separately from distinct issues", () => {
  expect(baseline()).toEqual({ reads: 142, exhaustiveRuns: 4, inProgressPoints: 8, manualRuns: 4 });
});

test("a later occurrence of a quote can contain the whole count", () => {
  const input = {
    findings: [
      { title: "18 points planned, including 8 points", claims: candidate.findings[0]!.claims },
    ],
  };
  const review = reviewFor(input);
  const reported = {
    ...review.reported,
    inProgressPoints: { ref: "F1", quote: "8 points", value: 8 },
  };
  expect(evaluate(input, { ...review, reported }).review.reported).toEqual(reported);
});

test.each(["R8.PLAN", "D999", "R2.L999-1000"])(
  "rejects an invented Record %s in a reason",
  (ref) => {
    const review = reviewFor(candidate);
    expect(() =>
      evaluate(candidate, { ...review, accuracy: { ...note, reason: "See " + ref + "." } }),
    ).toThrow(ref);
  },
);
