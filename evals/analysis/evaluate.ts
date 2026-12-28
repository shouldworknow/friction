import { Record } from "effect";
import { referenceCounts } from "./criteria.ts";
import { validateReview, type Count } from "./review.ts";
import { claimsOf } from "./passages.ts";

function compareCount(reference: number, reported: Count) {
  if (!reported) return { reference, reported, outcome: "not extracted" } as const;
  if (reported.value === reference) return { reference, reported, outcome: "match" } as const;
  return { reference, reported, outcome: "mismatch" } as const;
}

export function evaluate(candidate: unknown, judgment: unknown) {
  const { analysis, review, coverage } = validateReview(candidate, judgment);
  const claims = claimsOf(analysis);

  return {
    review,
    coverage,
    counts: Record.map(referenceCounts(), (reference, key) =>
      compareCount(reference, review.reported[key]),
    ),
    findings: analysis.findings.length,
    claims: claims.length,
    byStatement: Map.groupBy(claims, (claim) => claim.statement),
    citations: claims.flatMap((claim) => claim.evidence).length,
  };
}

export type Evaluation = ReturnType<typeof evaluate>;
