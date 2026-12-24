import { assert, expect, test } from "vite-plus/test";
import { harbor } from "@friction/harbor/analysis";
import sample from "@friction/harbor/sample.json" with { type: "json" };
import curatedReview from "./cases/curated.review.json" with { type: "json" };
import original from "./cases/original.json" with { type: "json" };
import originalReview from "./cases/original.review.json" with { type: "json" };
import sonnet from "./cases/sonnet.json" with { type: "json" };
import { referenceCounts } from "./criteria.ts";
import { compareCitations, evaluate, evaluationPrompt } from "./evaluate.ts";

test("the reviewer gets one anonymous Analysis and the Investigation context, without reference counts", () => {
  const prompt = evaluationPrompt(sample);
  expect(prompt).toContain(harbor.goal);
  expect(prompt).toContain(JSON.stringify(harbor.records));
  expect(prompt).toContain(JSON.stringify(sample));
  expect(prompt).not.toMatch(/codex|sonnet|claude/i);
  const [instructions] = prompt.split("CANDIDATE");
  expect(instructions).toContain("commitments");
  expect(instructions).toContain("retrieval");
  expect(instructions).not.toContain("142");
});

const forecast = { statement: "Eight points of work underway.", evidence: ["R4.PLAN"] };
const candidate = {
  findings: [{ title: "Uncertain forecast", claims: [forecast] }],
};
const note = { reason: "See the handoff.", evidence: ["R4.PLAN"] };
const missed = { ...note, status: "missed", source: null };
const source = { ref: "F1.C1", quote: "Eight points" };
function reviewFor(input: unknown) {
  const [header] = evaluationPrompt(input).split("\n");
  assert.isDefined(header);
  return {
    id: header.slice("Evaluation id: ".length),
    ambiguity: missed,
    communication: missed,
    exception: missed,
    commitments: missed,
    retrieval: missed,
    reported: { reads: null, exhaustiveRuns: null, inProgressPoints: null, manualRuns: null },
    accuracy: note,
    significance: note,
    support: { ...note, arithmetic: null, commitments: null },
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
    const [claim] = finding.claims;
    assert.isDefined(claim);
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

test("Harbor counts detail calls separately from distinct issues", () => {
  expect(referenceCounts()).toEqual({
    reads: 142,
    exhaustiveRuns: 4,
    inProgressPoints: 8,
    manualRuns: 4,
  });
});

test("a later occurrence of a quote can contain the whole count", () => {
  const input = {
    findings: [{ title: "18 points planned, including 8 points", claims: [forecast] }],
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

function claimAt(analysis: typeof sample, finding: number, claim: number) {
  const value = analysis.findings[finding]?.claims[claim];
  assert.isDefined(value, `Missing Claim F${finding + 1}.C${claim + 1}`);
  return value;
}

test("the same citations on different Claims leave both assertions without their full Evidence", () => {
  const misplaced = structuredClone(original);
  const writes = ["R1.L74-75", "R2.L74-75", "R3.L72-73", "R4.L74-75", "R5.L64-65"];
  claimAt(misplaced, 0, 0).evidence.push(...writes);
  claimAt(misplaced, 1, 0).evidence.push("R4.REF");

  const arithmetic = {
    ref: "F1.C1",
    quote: "Four actors explicitly reported doing the arithmetic themselves.",
    reason: "Count the reflections.",
    missing: [],
  };
  const commitments = {
    ref: "F2.C1",
    quote: "both promised fixes in the draft",
    reason: "Trace the assignments.",
    missing: [],
  };
  const support = { ...note, arithmetic, commitments };
  const complete = evaluate(sample, { ...reviewFor(sample), support });
  const misplacedReview = reviewFor(misplaced);
  const gaps = evaluate(misplaced, {
    ...misplacedReview,
    support: {
      ...note,
      arithmetic: { ...arithmetic, missing: ["R4.REF"] },
      commitments: { ...commitments, missing: writes },
    },
  });

  expect(gaps.citations).toBe(complete.citations);
  expect(compareCitations(complete, gaps).changes).toEqual([
    { before: "F1.C1", after: "F1.C1", added: writes, removed: ["R4.REF"] },
    { before: "F2.C1", after: "F2.C1", added: ["R4.REF"], removed: writes },
  ]);
  expect(complete.coverage.arithmetic?.cited).toHaveLength(5);
  expect(complete.coverage.commitments?.cited).toEqual(writes);
  expect(gaps.coverage.arithmetic?.missing).toEqual(["R4.REF"]);
  expect(gaps.coverage.commitments?.missing).toEqual(writes);
  expect(() => evaluate(misplaced, { ...misplacedReview, support })).toThrow(/F1.C1/);
});

test("coverage requires a Claim and its actual missing Records", () => {
  const review = reviewFor(candidate);
  const check = (ref: string, quote: string, missing: string[]) =>
    evaluate(candidate, {
      ...review,
      support: {
        ...review.support,
        arithmetic: { ref, quote, missing, reason: "Check every reflection." },
      },
    });
  const all = ["R1.REF", "R2.REF", "R3.REF", "R4.REF", "R5.REF"];
  expect(check("F1.C1", "Eight points", all.toReversed()).coverage.arithmetic?.cited).toEqual([]);
  expect(() => check("F1", "Uncertain forecast", all)).toThrow(/Claim/);
  expect(() => check("F1.C1", "Uncertain forecast", all)).toThrow(/quote/i);
  expect(() => check("F1.C1", "Eight points", [...all, "R7.REF"])).toThrow(/R7.REF/);
  expect(() => check("F1.C1", "Eight points", ["R1.REF", ...all.slice(0, 4)])).toThrow(/F1.C1/);
});

test("numeric comparisons retain the source and leave omissions unscored", () => {
  const review = reviewFor(candidate);
  const count = { ...source, value: 8 };
  const evaluation = evaluate(candidate, {
    ...review,
    reported: { ...review.reported, inProgressPoints: count },
  });
  expect(evaluation.counts.inProgressPoints).toEqual({
    reference: 8,
    reported: count,
    outcome: "match",
  });
  expect(evaluation.counts.reads).toEqual({
    reference: 142,
    reported: null,
    outcome: "not extracted",
  });
});

test("coverage changes show which Records appeared or disappeared on each assertion", () => {
  const before = evaluate(original, originalReview);
  const after = evaluate(sample, curatedReview);
  const { changes, matched } = compareCitations(before, after);
  expect(matched).toBe(10);
  expect(changes).toEqual([
    { before: "F1.C1", after: "F1.C1", added: ["R4.REF"], removed: [] },
    {
      before: "F2.C1",
      after: "F2.C1",
      added: ["R1.L74-75", "R2.L74-75", "R3.L72-73", "R4.L74-75", "R5.L64-65"],
      removed: [],
    },
  ]);
  expect(compareCitations(after, before).changes[0]).toMatchObject({
    added: [],
    removed: ["R4.REF"],
  });
  expect(compareCitations(before, before)).toEqual({ matched: 10, ambiguous: 0, changes: [] });
  expect(compareCitations(before, evaluate(candidate, reviewFor(candidate)))).toEqual({
    matched: 0,
    ambiguous: 0,
    changes: [],
  });
});

test("a reviewer who extracts manual arithmetic from a Claim must check its citations", () => {
  const support = { ...originalReview.support, arithmetic: null };
  expect(() => evaluate(original, { ...originalReview, support })).toThrow(/arithmetic.*F1.C1/i);
});

test("reusing a Claim number after changing the statement does not establish a citation change", () => {
  const revised = structuredClone(sample);
  claimAt(revised, 0, 0).statement += " The manager still had to check capacity.";
  const after = evaluate(revised, { ...curatedReview, id: reviewFor(revised).id });
  const comparison = compareCitations(evaluate(original, originalReview), after);
  expect(comparison.matched).toBe(9);
  expect(comparison.changes.map((change) => change.after)).toEqual(["F2.C1"]);
});

test("losing the customer promise changes citations even when all five assignments remain", () => {
  const edited = structuredClone(sample);
  const claim = claimAt(edited, 1, 0);
  claim.evidence = claim.evidence.filter((id) => id !== "D7");
  const after = evaluate(edited, { ...curatedReview, id: reviewFor(edited).id });
  expect(after.coverage.commitments?.cited).toHaveLength(5);
  expect(compareCitations(evaluate(sample, curatedReview), after).changes).toEqual([
    {
      before: "F2.C1",
      after: "F2.C1",
      added: [],
      removed: ["D7"],
    },
  ]);
});

test("counting full estimates on a different Claim cannot supply arithmetic coverage", () => {
  const arithmetic = {
    ...originalReview.support.arithmetic,
    ref: "F1.C2",
    quote: "All five actors later said they counted full estimates",
    missing: [],
  };
  const support = { ...originalReview.support, arithmetic };
  expect(() => evaluate(original, { ...originalReview, support })).toThrow(/arithmetic.*F1.C1/i);
});

test("moving detail calls away from the retrieval Claim is visible outside the two coverage checks", () => {
  const moved = structuredClone(sample);
  const other = claimAt(moved, 2, 0);
  const retrieval = claimAt(moved, 2, 1);
  const detailCalls = Array.from({ length: 25 }, (_, i) => `R5.L${12 + 2 * i}-${13 + 2 * i}`);
  expect(retrieval.evidence).toEqual(expect.arrayContaining(detailCalls));
  retrieval.evidence = retrieval.evidence.filter((id) => !detailCalls.includes(id));
  other.evidence.push(...detailCalls);
  const after = evaluate(moved, { ...curatedReview, id: reviewFor(moved).id });
  const before = evaluate(sample, curatedReview);
  expect(after.citations).toBe(before.citations);
  expect(compareCitations(before, after).changes).toEqual([
    { before: "F3.C1", after: "F3.C1", added: detailCalls, removed: [] },
    { before: "F3.C2", after: "F3.C2", added: [], removed: detailCalls },
  ]);
});

test("reordering Claims preserves unique matches and skips ambiguous repetitions", () => {
  const handoff = {
    statement: "Only the fourth handoff mentioned the assumption.",
    evidence: ["R4.PLAN"],
  };
  const first = { findings: [{ title: "Plan", claims: [forecast, handoff] }] };
  const second = {
    findings: [
      { title: "Review", claims: [handoff, handoff, { ...forecast, evidence: ["D8", "D12"] }] },
    ],
  };
  const from = evaluate(first, reviewFor(first));
  const to = evaluate(second, reviewFor(second));
  expect(compareCitations(from, to)).toEqual({
    matched: 1,
    ambiguous: 1,
    changes: [{ before: "F1.C1", after: "F1.C3", added: ["D8", "D12"], removed: ["R4.PLAN"] }],
  });
  expect(compareCitations(to, from).ambiguous).toBe(1);
});
