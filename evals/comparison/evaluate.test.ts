import { assert, expect, test } from "vite-plus/test";
import { misleadingComparison, savedComparison } from "./cases.ts";
import originalReview from "./cases/project-count.review.json" with { type: "json" };
import misleadingReview from "./cases/overclaim.review.json" with { type: "json" };
import { evaluate, packet } from "./evaluate.ts";

const candidate = savedComparison("project-count");
const original = packet("project-count", candidate);

test("the reviewer gets the chosen pair, its reference observations and one anonymous Comparison", () => {
  const { prompt, id } = original;

  expect(prompt).toContain(id);
  expect(prompt).toContain("C.R5.TURN2");
  expect(prompt).toContain("B.R1.PLAN");
  expect(prompt).toContain("PLT-39");
  const [assessment] = candidate.assessment;
  assert.isDefined(assessment);
  expect(prompt).toContain(assessment.statement);

  expect(prompt).not.toContain("The Change appears useful for review accuracy");
  expect(prompt).not.toContain("planSha256");
});

test("identical citations cannot transfer a favorable review to the opposite causal claim", () => {
  const altered = packet("project-count", misleadingComparison());

  const saved = evaluate(original, originalReview);
  const misleading = evaluate(altered, misleadingReview);

  expect(Array.from(original.claims.values(), (claim) => claim.evidence)).toEqual(
    Array.from(altered.claims.values(), (claim) => claim.evidence),
  );
  expect(saved.citations).toEqual(misleading.citations);

  expect(saved.review.timing).toEqual(originalReview.timing);
  expect(saved.review.decision.status).toBe("sound");
  expect(misleading.review.decision.status).toBe("misleading");
  expect(() => evaluate(altered, originalReview)).toThrow(/different input/);
});

test("every assessment Claim needs both Investigations, including later Claims", () => {
  const second = { statement: "Identical counts.", evidence: ["C.R2.PLAN"] };
  const analysis = { ...candidate, assessment: [...candidate.assessment, second] };

  expect(() => packet("project-count", analysis)).toThrow(/A2 must cite both/);

  second.evidence.push("B.R1.PLAN");
  const pair = packet("project-count", analysis);

  expect(pair.claims.get("A2")).toEqual(second);
  expect(() => evaluate(pair, originalReview)).toThrow(/different input/);
});

test("removing the Recommendation changes the packet even when the Findings stay the same", () => {
  const withoutAdvice = packet("project-count", { ...candidate, recommendation: null });

  expect(withoutAdvice.id).not.toBe(original.id);
  expect(() => evaluate(original, { ...originalReview, id: "old" })).toThrow(/different input/);
});

function reviewTiming(changes: object) {
  const timing = { ...originalReview.timing, ...changes };
  return evaluate(original, { ...originalReview, timing }).review.timing;
}

test("a reviewer must quote the Claim they identify and cite existing Records", () => {
  const quote = "Attribution is inconclusive.";

  expect(reviewTiming({ source: { ref: "A1", quote } }).source).toEqual({ ref: "A1", quote });
  expect(() => reviewTiming({ source: { ref: "A2", quote } })).toThrow(/A2/);
  expect(() => reviewTiming({ source: { ref: "R", quote } })).toThrow(/quote/i);
  expect(() => reviewTiming({ evidence: ["B.R9.PLAN"] })).toThrow(/B.R9.PLAN/);
});

test("reviewer explanations can mention a Run but must use real Claim and Record IDs", () => {
  expect(reviewTiming({ reason: "In C.R2, see C.R2.TURN1." }).status).toBe("sound");

  expect(() => reviewTiming({ reason: "F99.4 overstates the result." })).toThrow(/F99.4/);
  expect(() => reviewTiming({ reason: "A30 ignores C.R2.TURN1." })).toThrow(/A30/);
  expect(() => reviewTiming({ reason: "See C.R8.TURN1." })).toThrow(/C.R8.TURN1/);
});

test("every question needs a judgment and only a missed insight has no source", () => {
  expect(reviewTiming({ status: "missed", source: null }).status).toBe("missed");

  expect(() => reviewTiming({ status: "missed" })).toThrow(/timing/);
  expect(() => reviewTiming({ source: null })).toThrow(/timing/);
  expect(() => evaluate(original, { ...originalReview, accuracy: undefined })).toThrow(/accuracy/);
});
