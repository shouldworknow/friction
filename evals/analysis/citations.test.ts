import { expect, test } from "vite-plus/test";
import sample from "@friction/harbor/sample.json" with { type: "json" };
import curatedReview from "./cases/curated.review.json" with { type: "json" };
import original from "./cases/original.json" with { type: "json" };
import originalReview from "./cases/original.review.json" with { type: "json" };
import { compareCitations } from "./citations.ts";
import { evaluate } from "./evaluate.ts";
import { candidate, claimAt, emptyReview, evaluationId, forecast } from "./testing.ts";

const before = evaluate(original, originalReview);
const curated = evaluate(sample, curatedReview);
const assignments = ["R1.L74-75", "R2.L74-75", "R3.L72-73", "R4.L74-75", "R5.L64-65"];

function evaluateEdited(edit: (analysis: typeof sample) => void) {
  const edited = structuredClone(sample);
  edit(edited);
  return evaluate(edited, { ...curatedReview, id: evaluationId(edited) });
}

test("added Records are listed on the Claim that gained them", () => {
  expect(compareCitations(before, curated)).toEqual({
    matched: 10,
    ambiguous: 0,
    changes: [
      { before: "F1.C1", after: "F1.C1", added: ["R4.REF"], removed: [] },
      { before: "F2.C1", after: "F2.C1", added: assignments, removed: [] },
    ],
  });
});

test("removed Records are listed on the Claim that lost them", () => {
  expect(compareCitations(curated, before).changes).toEqual([
    { before: "F1.C1", after: "F1.C1", added: [], removed: ["R4.REF"] },
    { before: "F2.C1", after: "F2.C1", added: [], removed: assignments },
  ]);
});

test("an Analysis has no changes from itself", () => {
  expect(compareCitations(before, before)).toEqual({ matched: 10, ambiguous: 0, changes: [] });
});

test("Analyses without a shared statement have nothing to compare", () => {
  const unrelated = evaluate(candidate, emptyReview(candidate));
  expect(compareCitations(before, unrelated)).toEqual({ matched: 0, ambiguous: 0, changes: [] });
});

test("a Claim whose statement changed is no longer compared, even under the same number", () => {
  const revised = evaluateEdited((analysis) => {
    claimAt(analysis, 1, 1).statement += " The manager still had to check capacity.";
  });

  const { matched, changes } = compareCitations(before, revised);
  expect(matched).toBe(9);
  expect(changes.map((change) => change.after)).toEqual(["F2.C1"]);
});

test("losing the customer promise shows up even when coverage stays complete", () => {
  const edited = evaluateEdited((analysis) => {
    const claim = claimAt(analysis, 2, 1);
    claim.evidence = claim.evidence.filter((id) => id !== "D7");
  });

  expect(edited.coverage.commitments?.missing).toEqual([]);
  expect(compareCitations(curated, edited).changes).toEqual([
    { before: "F2.C1", after: "F2.C1", added: [], removed: ["D7"] },
  ]);
});

test("moving citations between Claims shows up even when their total stays the same", () => {
  const detailCalls = Array.from({ length: 25 }, (_, i) => `R5.L${12 + 2 * i}-${13 + 2 * i}`);
  expect(claimAt(sample, 3, 2).evidence).toEqual(expect.arrayContaining(detailCalls));

  const moved = evaluateEdited((analysis) => {
    const retrieval = claimAt(analysis, 3, 2);
    retrieval.evidence = retrieval.evidence.filter((id) => !detailCalls.includes(id));
    claimAt(analysis, 3, 1).evidence.push(...detailCalls);
  });

  expect(moved.citations).toBe(curated.citations);
  expect(compareCitations(curated, moved).changes).toEqual([
    { before: "F3.C1", after: "F3.C1", added: detailCalls, removed: [] },
    { before: "F3.C2", after: "F3.C2", added: [], removed: detailCalls },
  ]);
});

function evaluateClaims(claims: (typeof forecast)[]) {
  const analysis = { findings: [{ title: "Plan", claims }] };
  return evaluate(analysis, emptyReview(analysis));
}

const handoff = {
  statement: "Only the fourth handoff mentioned the assumption.",
  evidence: ["R4.PLAN"],
};

test("a Claim is matched by its statement after it moves", () => {
  const first = evaluateClaims([forecast, handoff]);
  const reordered = evaluateClaims([handoff, { ...forecast, evidence: ["D8", "D12"] }]);

  expect(compareCitations(first, reordered)).toEqual({
    matched: 2,
    ambiguous: 0,
    changes: [{ before: "F1.C1", after: "F1.C2", added: ["D8", "D12"], removed: ["R4.PLAN"] }],
  });
});

test("a statement repeated on either side is skipped as ambiguous", () => {
  const once = evaluateClaims([handoff]);
  const twice = evaluateClaims([handoff, handoff]);
  const skipped = { matched: 0, ambiguous: 1, changes: [] };

  expect(compareCitations(once, twice)).toEqual(skipped);
  expect(compareCitations(twice, once)).toEqual(skipped);
});
