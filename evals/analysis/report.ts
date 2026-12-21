import { harbor } from "@friction/harbor/analysis";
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
  if (matched && !changes.length) lines.push("  Matching Claims cite the same Records.");
  for (const { before, after, added, removed } of changes) {
    const from = before === after ? "" : ` (previously ${before})`;
    if (added.length) lines.push(`  - ${result.name} ${after} added ${added.join(", ")}${from}.`);
    if (removed.length)
      lines.push(`  - ${result.name} ${after} dropped ${removed.join(", ")}${from}.`);
  }
  return lines;
}

function reviewerEvidence(ids: readonly string[]) {
  return "Reviewer evidence · " + ids.join(", ");
}

function notes({ name, review, coverage, counts: checks }: Result) {
  const lines = [`## ${name}`];
  for (const [key, label] of discoveries) {
    const { status, reason, source, evidence } = review[key];
    lines.push(`**${label} (${status})** ${reason}`);
    if (source) lines.push(excerpt(source));
    lines.push(reviewerEvidence(evidence));
  }

  lines.push("**Accuracy** " + review.accuracy.reason, reviewerEvidence(review.accuracy.evidence));
  for (const [key, label] of counts) {
    const { reported, reference } = checks[key];
    if (reported)
      lines.push(`**${label}** ${reported.value} vs ${reference} · ${excerpt(reported)}`);
  }

  lines.push(
    "**Evidence support** " + review.support.reason,
    reviewerEvidence(review.support.evidence),
  );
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
  return lines.join("\n\n");
}

type Results = [Result, ...Result[]];

function measures(results: Results) {
  const [first] = results;
  const row = (label: string, reference: string, cell: (result: Result) => string) =>
    `| ${label} | ${reference} | ${results.map(cell).join(" | ")} |`;
  return [
    row("Measure", "Reference", (r) => r.name),
    row("---", "---", () => "---"),
    ...discoveries.map(([key, label]) => row(label, "found", (r) => r.review[key].status)),
    ...assertions.map(([key, label, records]) =>
      row(label, records, (r) => {
        const item = r.coverage[key];
        return item
          ? `${item.ref} · ${item.cited.length}/${item.cited.length + item.missing.length}`
          : "Not identified";
      }),
    ),
    ...counts.map(([key, label]) =>
      row(label, String(first.counts[key].reference), (r) => {
        const { reported, outcome } = r.counts[key];
        if (!reported) return "Not extracted";
        return `${reported.value} (${outcome === "match" ? "matches" : "differs"})`;
      }),
    ),
    row(
      "Findings / Claims / citations",
      "—",
      (r) => `${r.findings} / ${r.claims} / ${r.citations}`,
    ),
  ].join("\n");
}

export function report(results: Results) {
  const [baseline, ...others] = results;
  const sections = [
    "# Harbor Evaluation",
    harbor.goal,
    "Five original Runs. Reviewers identify discoveries and extract counts. Coverage shows which Records a Claim cites, even when those Records contradict it.",
    measures(results),
  ];
  if (others.length) {
    sections.push(
      `## Citation changes from ${baseline.name}`,
      others.flatMap((result) => citationChanges(baseline, result)).join("\n"),
    );
  }

  sections.push("## What reviewers found important");
  for (const { name, review } of results) {
    sections.push(
      `**${name}** ${review.significance.reason}`,
      reviewerEvidence(review.significance.evidence),
    );
  }

  sections.push(
    "Reviewer judgments are advisory. F2.C1 means the first Claim of the second Finding. Check quoted numbers in context and look up Record IDs in `examples/harbor/records/baseline.json`. Reviewers can cite Records the Claim omitted.",
    ...results.map(notes),
  );
  return sections.join("\n\n");
}
