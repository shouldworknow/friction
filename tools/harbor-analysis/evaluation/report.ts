import { baseline } from "./criteria.ts";
import type { Evaluation } from "./evaluate.ts";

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

function notes({ name, review }: Result) {
  const lines = [`## ${name}`];
  for (const [key, label] of discoveries) {
    const item = review[key];
    lines.push(`**${label} (${item.status})** ${item.reason}`);
    if (item.source) lines.push(excerpt(item.source));
    lines.push("Records " + item.evidence.join(", "));
  }
  for (const [key, label] of counts) {
    const count = review.reported[key];
    if (count) lines.push(`**${label} (${count.value})** ${excerpt(count)}`);
  }
  for (const [key, label] of [
    ["accuracy", "Accuracy"],
    ["significance", "Significance"],
    ["support", "Evidence support"],
  ] as const) {
    const item = review[key];
    lines.push(`**${label}** ${item.reason}`, "Records " + item.evidence.join(", "));
  }
  return lines.join("\n\n");
}

export function report(results: Result[]) {
  const facts = baseline();
  const row = (label: string, reference: string, cell: (result: Result) => string) =>
    `| ${label} | ${reference} | ${results.map(cell).join(" | ")} |`;
  return [
    "# Harbor Evaluation",
    "",
    "Five original Runs. Discovery and Evidence judgments are advisory. ✓ and ✗ compare numbers extracted by reviewers with the reference. An omitted number stays unscored.",
    "",
    row("Measure", "Reference", (r) => r.name),
    row("---", "---", () => "---"),
    row(
      "Findings / Claims / citations",
      "—",
      (r) => `${r.findings} / ${r.claims} / ${r.citations}`,
    ),
    ...discoveries.map(([key, label]) => row(label, "found", (r) => r.review[key].status)),
    ...counts.map(([key, label]) =>
      row(label, String(facts[key]), (r) => {
        const count = r.review.reported[key];
        if (!count) return "Not stated";
        return `${count.value} ${count.value === facts[key] ? "✓" : "✗"}`;
      }),
    ),
    "",
    results.map(notes).join("\n\n"),
  ].join("\n");
}
