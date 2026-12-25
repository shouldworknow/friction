import { expect, test } from "vite-plus/test";
import sample from "@friction/harbor/sample.json" with { type: "json" };
import curatedReview from "./cases/curated.review.json" with { type: "json" };
import original from "./cases/original.json" with { type: "json" };
import originalReview from "./cases/original.review.json" with { type: "json" };
import { evaluate } from "./evaluate.ts";
import { candidate, claimAt, emptyReview, evaluationId } from "./testing.ts";

function evaluatePoints(value: number) {
  const review = emptyReview(candidate);
  const inProgressPoints = { ref: "F1.C1", quote: "Eight points of work", value };
  const reported = { ...review.reported, inProgressPoints };
  return evaluate(candidate, { ...review, reported }).counts;
}

test("a reported count keeps its source beside the reference", () => {
  expect(evaluatePoints(8).inProgressPoints).toEqual({
    reference: 8,
    reported: { ref: "F1.C1", quote: "Eight points of work", value: 8 },
    outcome: "match",
  });
});

test("a count the Analysis leaves out isn't scored", () => {
  expect(evaluatePoints(8).reads).toEqual({
    reference: 142,
    reported: null,
    outcome: "not extracted",
  });
});

const before = evaluate(original, originalReview);
const after = evaluate(sample, curatedReview);
const assignments = ["R1.L74-75", "R2.L74-75", "R3.L72-73", "R4.L74-75", "R5.L64-65"];
const curatedCitations = ["R4.REF", ...assignments];

test("curation adds six citations and changes nothing else", () => {
  const uncurated = structuredClone(sample);
  for (const claim of [claimAt(uncurated, 1, 1), claimAt(uncurated, 2, 1)]) {
    claim.evidence = claim.evidence.filter((id) => !curatedCitations.includes(id));
  }

  expect(uncurated).toEqual(original);
  expect(after.citations - before.citations).toBe(6);
});

test("the original reviewer had already found the six Records that curation cites", () => {
  expect(before.review.support.evidence).toEqual(expect.arrayContaining(curatedCitations));
});

test.each([
  ["original", before.review],
  ["curated", after.review],
])("the %s review finds every discovery and the same counts", (_, review) => {
  const { ambiguity, communication, exception, commitments, retrieval, reported } = review;
  const discoveries = [ambiguity, communication, exception, commitments, retrieval];

  expect(discoveries.map(({ status }) => status)).toEqual(Array(5).fill("found"));
  expect(reported).toMatchObject({
    reads: null,
    exhaustiveRuns: null,
    inProgressPoints: { value: 8 },
    manualRuns: { value: 4 },
  });
});

test("a Claim that cites every Record an assertion needs has complete coverage", () => {
  expect(after.coverage).toMatchObject({
    arithmetic: { cited: ["R1.REF", "R2.REF", "R3.REF", "R4.REF", "R5.REF"], missing: [] },
    commitments: { cited: assignments, missing: [] },
  });
});

const misplaced = structuredClone(original);
claimAt(misplaced, 1, 1).evidence.push(...assignments);
claimAt(misplaced, 2, 1).evidence.push("R4.REF");

test("citing the needed Records on another Claim leaves an assertion uncovered", () => {
  const evaluation = evaluate(misplaced, { ...originalReview, id: evaluationId(misplaced) });

  expect(evaluation.citations).toBe(after.citations);
  expect(evaluation.coverage).toMatchObject({
    arithmetic: { missing: ["R4.REF"] },
    commitments: { missing: assignments },
  });
});

test("a reviewer can't call misplaced citations complete", () => {
  const review = { ...curatedReview, id: evaluationId(misplaced) };
  expect(() => evaluate(misplaced, review)).toThrow(/F1.C1/);
});
