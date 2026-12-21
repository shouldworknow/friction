import type { Claim } from "@friction/analysis";

export function reviewCitations({
  records,
  claims,
}: {
  records: Readonly<Record<string, unknown>>;
  claims: ReadonlyMap<string, Claim>;
}) {
  const groups = ["B.", "C."].map((prefix) =>
    Object.keys(records).filter((id) => id.startsWith(prefix)),
  );
  const distinct = new Set<string>();
  function review(evidence: readonly string[]) {
    const cited = new Set(evidence);
    for (const id of cited) distinct.add(id);
    function coverage(pattern: RegExp) {
      return groups
        .map((ids) => {
          const available = ids.filter((id) => pattern.test(id));
          return available.filter((id) => cited.has(id)).length + "/" + available.length;
        })
        .join(" + ");
    }
    return {
      plans: coverage(/\.PLAN$/),
      drafts: coverage(/\.AFTER$/),
      steps: coverage(/\.STEP\d+$/),
      turns: coverage(/\.TURN\d+$/),
    };
  }

  const rows = Object.fromEntries(
    Array.from(claims, ([ref, claim]) => [ref, review(claim.evidence)]),
  );
  return { distinct: distinct.size, rows };
}
