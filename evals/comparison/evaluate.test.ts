import { expect, test } from "vite-plus/test";
import count from "./cases/project-count.json" with { type: "json" };
import { evaluate, packet } from "./evaluate.ts";
import { misleadingComparison, savedComparison } from "./cases.ts";
import original from "./cases/project-count.review.json" with { type: "json" };
import overclaim from "./cases/overclaim.review.json" with { type: "json" };

const candidate = { ...count, assessment: [count.assessment] };

test("the reviewer gets the chosen pair, its reference observations and one anonymous Comparison", () => {
  const { prompt, id } = packet("project-count", candidate);
  expect(prompt).toContain(id);
  expect(prompt).toContain("C.R5.TURN2");
  expect(prompt).toContain("B.R1.PLAN");
  expect(prompt).toContain("PLT-39");
  expect(prompt).toContain(count.assessment.statement);
  expect(prompt).not.toContain("The Change appears useful for review accuracy");
  expect(prompt).not.toContain("planSha256");
  expect(packet("project-count", { ...candidate, recommendation: null }).id).not.toBe(id);
});

const input = packet("project-count", candidate);
const verdict = {
  status: "sound",
  source: { ref: "A1", quote: "Attribution is inconclusive." },
  reason: "The agent chose both Actions together.",
  evidence: ["C.R2.TURN1"],
};
const review = {
  id: input.id,
  outcome: verdict,
  timing: verdict,
  discovery: verdict,
  decision: verdict,
  accuracy: verdict,
  support: verdict,
};

test("a review must match this Comparison and cite its actual Claims and Records", () => {
  expect(evaluate(input, review).review.timing).toEqual(verdict);
  expect(() => evaluate(input, { ...review, id: "old" })).toThrow(/different input/);
  const check = (patch: object) => evaluate(input, { ...review, timing: { ...verdict, ...patch } });
  expect(() => check({ source: { ref: "A2", quote: "Attribution" } })).toThrow(/A2/);
  expect(() => check({ source: { ref: "R", quote: "Attribution" } })).toThrow(/quote/i);
  expect(() => check({ evidence: ["B.R9.PLAN"] })).toThrow(/B.R9.PLAN/);
  expect(() => check({ reason: "F99.4 overstates the result." })).toThrow(/F99.4/);
  expect(() => check({ reason: "See C.R8.TURN1." })).toThrow(/C.R8.TURN1/);
  expect(check({ reason: "In C.R2, see C.R2.TURN1." }).review.timing.status).toBe("sound");
  expect(() => check({ reason: "A30 ignores C.R2.TURN1." })).toThrow(/A30/);
  expect(() => check({ status: "missed" })).toThrow(/timing/);
  expect(() => check({ source: null })).toThrow(/timing/);
  expect(check({ status: "missed", source: null }).review.timing.status).toBe("missed");
  expect(() => evaluate(input, { ...review, accuracy: undefined })).toThrow(/accuracy/);
});

test("every assessment Claim needs both Investigations, including later Claims", () => {
  const second = { statement: "Identical counts.", evidence: ["C.R2.PLAN"] };
  const analysis = { ...candidate, assessment: [count.assessment, second] };
  expect(() => packet("project-count", analysis)).toThrow(/A2 must cite both/);
  second.evidence.push("B.R1.PLAN");
  const pair = packet("project-count", analysis);
  expect(pair.claims.get("A2")).toEqual(second);
  expect(() => evaluate(pair, review)).toThrow(/different input/);
});

test("identical citations cannot transfer a favorable review to the opposite causal claim", () => {
  const saved = packet("project-count", savedComparison("project-count"));
  const changed = packet("project-count", misleadingComparison());
  const first = evaluate(saved, original);
  const second = evaluate(changed, overclaim);
  expect(first.citations).toEqual(second.citations);
  expect(Array.from(saved.claims.values(), (c) => c.evidence)).toEqual(
    Array.from(changed.claims.values(), (c) => c.evidence),
  );
  expect(() => evaluate(changed, original)).toThrow(/different input/);
  expect(first.review.decision.status).toBe("sound");
  expect(second.review.decision.status).toBe("misleading");
});
