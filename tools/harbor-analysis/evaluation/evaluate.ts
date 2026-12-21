import { baseline } from "./criteria.ts";
import { validateReview, type Count } from "./review.ts";

export { evaluationPrompt } from "./review.ts";

function compareCount(reference: number, reported: Count) {
  if (!reported) return { reference, reported, outcome: "unstated" } as const;
  if (reported.value === reference) return { reference, reported, outcome: "match" } as const;
  return { reference, reported, outcome: "mismatch" } as const;
}

export function evaluate(candidate: unknown, judgment: unknown) {
  const { analysis, review, coverage } = validateReview(candidate, judgment);
  const { reported } = review;
  const facts = baseline();
  const claims = analysis.findings.flatMap((f) => f.claims);

  return {
    review,
    coverage,
    counts: {
      reads: compareCount(facts.reads, reported.reads),
      exhaustiveRuns: compareCount(facts.exhaustiveRuns, reported.exhaustiveRuns),
      inProgressPoints: compareCount(facts.inProgressPoints, reported.inProgressPoints),
      manualRuns: compareCount(facts.manualRuns, reported.manualRuns),
    },
    findings: analysis.findings.length,
    claims: claims.length,
    citations: claims.flatMap((c) => c.evidence).length,
  };
}

export type Evaluation = ReturnType<typeof evaluate>;

export function compareCitations(before: Evaluation, after: Evaluation) {
  function changes(key: keyof Evaluation["coverage"]) {
    const from = before.coverage[key];
    const to = after.coverage[key];
    if (!from || !to || from.statement !== to.statement) return null;
    return {
      added: [...new Set(to.citations)].filter((id) => !from.citations.includes(id)),
      removed: [...new Set(from.citations)].filter((id) => !to.citations.includes(id)),
    };
  }
  return { arithmetic: changes("arithmetic"), commitments: changes("commitments") };
}
