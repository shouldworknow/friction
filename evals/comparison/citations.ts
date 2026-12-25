import type { Claim } from "@friction/analysis";

type Comparison = {
  records: Readonly<Record<string, unknown>>;
  claims: ReadonlyMap<string, Claim>;
};

function claimCoverage(groups: string[][], claim: Claim) {
  const cited = new Set(claim.evidence);

  function coverage(pattern: RegExp) {
    return groups
      .map((ids) => {
        const available = ids.filter((id) => pattern.test(id));
        const count = available.filter((id) => cited.has(id)).length;
        return `${count}/${available.length}`;
      })
      .join(" + ");
  }

  // A Record belongs to the Run that its ID starts with, such as B.R1.
  function runs(ids: string[]) {
    const all = new Set(ids.flatMap((id) => /^\w\.R\d+(?=\.)/.exec(id) ?? []));
    const reached = [...all].filter((run) => claim.evidence.some((id) => id.startsWith(`${run}.`)));
    return `${reached.length}/${all.size}`;
  }

  return {
    runs: groups.map(runs).join(" + "),
    plans: coverage(/\.PLAN$/),
    drafts: coverage(/\.AFTER$/),
    steps: coverage(/\.STEP\d+$/),
    turns: coverage(/\.TURN\d+$/),
  };
}

export function reviewCitations({ records, claims }: Comparison) {
  const ids = Object.keys(records);
  const groups = ["B.", "C."].map((prefix) => ids.filter((id) => id.startsWith(prefix)));

  const distinct = new Set<string>();
  const rows: Record<string, ReturnType<typeof claimCoverage>> = {};
  for (const [ref, claim] of claims) {
    for (const id of claim.evidence) distinct.add(id);
    rows[ref] = claimCoverage(groups, claim);
  }

  return { distinct: distinct.size, rows };
}
