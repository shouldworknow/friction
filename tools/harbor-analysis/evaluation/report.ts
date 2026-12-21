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

function changes(baseline: Result, result: Result) {
  const differences = compareCitations(baseline, result);
  const lines: string[] = [];
  for (const [key, label] of assertions) {
    const change = differences[key];
    const current = result.coverage[key];
    if (!change || !current) {
      lines.push(
        `- ${result.name} · ${label} — no identical Claim to compare with ${baseline.name}.`,
      );
      continue;
    }
    const subject = `**${label}** · ${result.name} ${current.ref}`;
    if (change.added.length) lines.push(`- ${subject} added ${change.added.join(", ")}.`);
    if (change.removed.length) lines.push(`- ${subject} dropped ${change.removed.join(", ")}.`);
  }
  if (!lines.length) lines.push(`- ${result.name} cites the same Records on both Claims.`);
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
          ...others.flatMap((result) => changes(baseline, result)),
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
