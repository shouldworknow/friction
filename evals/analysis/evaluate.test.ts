import { expect, test } from "vite-plus/test";
import sample from "@friction/harbor/sample.json" with { type: "json" };
import curatedReview from "./cases/curated.review.json" with { type: "json" };
import original from "./cases/original.json" with { type: "json" };
import originalReview from "./cases/original.review.json" with { type: "json" };
import { evaluate } from "./evaluate.ts";
import { candidate, claimAt, emptyReview, evaluationId, forecast } from "./testing.ts";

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

test("Findings, Claims and citations are counted separately", () => {
  const claims = [forecast, { ...forecast, evidence: ["R1.PLAN", "R4.PLAN"] }];
  const analysis = { findings: [{ title: "Uncertain forecast", claims }] };

  expect(evaluate(analysis, emptyReview(analysis))).toMatchObject({
    findings: 1,
    claims: 2,
    citations: 3,
  });
});

const after = evaluate(sample, curatedReview);
const assignments = ["R1.L74-75", "R2.L74-75", "R3.L72-73", "R4.L74-75", "R5.L64-65"];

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
