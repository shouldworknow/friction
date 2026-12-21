import { compareCitations, type Evaluation } from "./evaluate.ts";

type Result = Evaluation & { name: string };

const discoveries = [
  ["ambiguity", "Remaining effort is uncertain"],
  ["communication", "Reflection vs handoff"],
  ["exception", "Run 4 exception"],
  ["commitments", "Project filter risk"],
  ["retrieval", "Detail retrieval"],
] as const;

const counts = [
  ["reads", "Issue detail calls"],
  ["exhaustiveRuns", "Runs opening every unfinished issue"],
  ["inProgressPoints", "In-progress points"],
  ["manualRuns", "Reflections reporting manual arithmetic"],
] as const;

function excerpt({ ref, quote }: { ref: string; quote: string }) {
  return `${ref} “${quote}”`;
}

const assertions = [
  ["arithmetic", "Manual arithmetic", "Reflections"],
  ["commitments", "Both CSV fixes saved", "Assignment calls"],
] as const;

function citationChanges(baseline: Result, result: Result) {
  const { matched, ambiguous, changes } = compareCitations(baseline, result);
  const lines = [
    `- ${result.name} · ${matched} of ${result.claims} Claims match unique statements in ${baseline.name}.`,
  ];
  if (ambiguous) lines.push(`  Skipped repeated statements (${ambiguous}).`);
  if (matched && !changes.length) lines.push("  Citations on matching Claims are unchanged.");
  for (const { before, after, added, removed } of changes) {
    const from = before === after ? "" : ` (previously ${before})`;
    if (added.length) lines.push(`  - ${result.name} ${after} added ${added.join(", ")}${from}.`);
    if (removed.length)
      lines.push(`  - ${result.name} ${after} dropped ${removed.join(", ")}${from}.`);
  }
  return lines;
}

function notes({ name, review, coverage, counts: checks }: Result) {
  const lines = [
    `## ${name}`,
    "**Significance** " + review.significance.reason,
    "Records " + review.significance.evidence.join(", "),
  ];
  for (const [key, label, records] of assertions) {
    const item = coverage[key];
    if (!item) continue;
    lines.push(
      `**${label}** ${excerpt(item)}`,
      item.reason,
      records + " cited · " + (item.cited.join(", ") || "none"),
      records + " missing · " + (item.missing.join(", ") || "none"),
    );
  }

  lines.push(
    "**Accuracy** " + review.accuracy.reason,
    "Records " + review.accuracy.evidence.join(", "),
  );
  for (const [key, label] of counts) {
    const { reported, reference } = checks[key];
    if (reported)
      lines.push(`**${label}** ${reported.value} vs ${reference} · ${excerpt(reported)}`);
  }
  lines.push(
    "**Evidence support** " + review.support.reason,
    "Records " + review.support.evidence.join(", "),
  );
  for (const [key, label] of discoveries) {
    const item = review[key];
    lines.push(`**${label} (${item.status})** ${item.reason}`);
    if (item.source) lines.push(excerpt(item.source));
    lines.push("Records " + item.evidence.join(", "));
  }
  return lines.join("\n\n");
}

export function report(results: [Result, ...Result[]]) {
  const [baseline, ...others] = results;
  const row = (label: string, reference: string, cell: (result: Result) => string) =>
    `| ${label} | ${reference} | ${results.map(cell).join(" | ")} |`;
  return [
    "# Harbor Evaluation",
    "",
    "Five original Runs. Coverage shows which Records the reviewed Claim cites. A Claim can cite every relevant Record and still be wrong.",
    "",
    ...(others.length
      ? [
          `## Citation changes from ${baseline.name}`,
          "",
          ...others.flatMap((result) => citationChanges(baseline, result)),
          "",
        ]
      : []),
    row("Measure", "Reference", (r) => r.name),
    row("---", "---", () => "---"),
    ...assertions.map(([key, label, records]) =>
      row(label, records, (r) => {
        const item = r.coverage[key];
        return item
          ? `${item.ref} · ${item.cited.length}/${item.cited.length + item.missing.length}`
          : "Not identified";
      }),
    ),
    ...discoveries.map(([key, label]) => row(label, "found", (r) => r.review[key].status)),
    ...counts.map(([key, label]) =>
      row(label, String(baseline.counts[key].reference), (r) => {
        const { reported, outcome } = r.counts[key];
        if (!reported) return "Not stated";
        return `${reported.value} (${outcome === "match" ? "matches" : "differs"})`;
      }),
    ),
    row(
      "Findings / Claims / citations",
      "—",
      (r) => `${r.findings} / ${r.claims} / ${r.citations}`,
    ),
    "",
    "Reviewers select the Claims and numbers. Only the extracted values are compared. Check their meaning in the excerpts below. Reviewer judgments are advisory.",
    "",
    results.map(notes).join("\n\n"),
  ].join("\n");
}
