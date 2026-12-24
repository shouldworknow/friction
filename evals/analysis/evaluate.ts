import { referenceCounts } from "./criteria.ts";
import { validateReview, type Count } from "./review.ts";

export { evaluationPrompt } from "./review.ts";

function compareCount(reference: number, reported: Count) {
  if (!reported) return { reference, reported, outcome: "not extracted" } as const;
  if (reported.value === reference) return { reference, reported, outcome: "match" } as const;
  return { reference, reported, outcome: "mismatch" } as const;
}

export function evaluate(candidate: unknown, judgment: unknown) {
  const { analysis, review, coverage } = validateReview(candidate, judgment);
  const { reported } = review;
  const facts = referenceCounts();
  const claims = analysis.findings.flatMap((finding, i) =>
    finding.claims.map((claim, j) => ({ ...claim, ref: `F${i + 1}.C${j + 1}` })),
  );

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
    byStatement: Map.groupBy(claims, (claim) => claim.statement),
    citations: claims.flatMap((c) => c.evidence).length,
  };
}

export type Evaluation = ReturnType<typeof evaluate>;

function uniqueClaim<T>(claims: T[]) {
  return claims.length === 1 ? claims[0] : undefined;
}

export function compareCitations(before: Evaluation, after: Evaluation) {
  const changes = [];
  let matched = 0;
  let ambiguous = 0;
  for (const [statement, previous] of before.byStatement) {
    const current = after.byStatement.get(statement);
    if (!current) continue;
    const from = uniqueClaim(previous);
    const to = uniqueClaim(current);
    if (!from || !to) {
      ambiguous++;
      continue;
    }
    matched++;
    const oldIds = new Set(from.evidence);
    const newIds = new Set(to.evidence);
    const added = [...newIds].filter((id) => !oldIds.has(id));
    const removed = [...oldIds].filter((id) => !newIds.has(id));
    if (added.length || removed.length)
      changes.push({ before: from.ref, after: to.ref, added, removed });
  }
  return { matched, ambiguous, changes };
}
