import type { evaluate } from "./evaluate.ts";

type Result = ReturnType<typeof evaluate> & { label: string };

function renderCitations({ label, citations }: Result) {
  const lines = Object.entries(citations.rows).map(
    ([ref, row]) => `| ${ref} | ${row.plans} | ${row.drafts} | ${row.steps} | ${row.turns} |`,
  );
  return [
    "<details>",
    `<summary>${label} · ${citations.distinct} distinct Records cited</summary>`,
    "",
    "Direct citations per Claim, Baseline + after the Change. Coverage alone cannot establish support.",
    "",
    "| Claim | Handoffs | Saved states | Steps | Turns |",
    "| --- | --- | --- | --- | --- |",
    ...lines,
    "",
    "</details>",
  ].join("\n");
}

const row = (cells: string[]) => "| " + cells.join(" | ") + " |";

function observations({ outcomes }: Result) {
  return [
    "| Recorded outcomes | Baseline | After the Change |",
    "| --- | --- | --- |",
    row(["Exact handoff issue lists", ...outcomes.map((run) => run.exact)]),
    row(["Correct headline totals", ...outcomes.map((run) => run.totals)]),
    row(["Both promised fixes saved", ...outcomes.map((run) => run.bothFixes)]),
    row(["Calls", ...outcomes.map((run) => String(run.calls))]),
  ].join("\n");
}

export function report(saved: Result, other?: Result) {
  const results = other ? [saved, other] : [saved];

  const summary = [
    row(["Question", ...results.map((r) => r.label)]),
    row(["---", ...results.map(() => "---")]),
  ];
  const details = [];
  for (const key of [
    "outcome",
    "timing",
    "discovery",
    "decision",
    "accuracy",
    "support",
  ] as const) {
    const judgments = results.map((result) => result.review[key]);
    summary.push(row([key, ...judgments.map((j) => j.status)]));
    details.push("## " + saved.questions[key]);
    judgments.forEach(({ reason, evidence, source, status }, i) => {
      const quote = source ? ` · ${source.ref} “${source.quote}”` : "";
      details.push(
        `**${results[i]!.label} · ${status}**${quote}\n\n${reason}\n\n<details><summary>Reviewer Evidence</summary>\n\n${evidence.join(", ")}\n\n</details>`,
      );
    });
  }
  return [
    "# " + saved.intent,
    saved.change,
    observations(saved),
    "Independent reviewer judgments are advisory. Check the reasons and counterexamples before acting.",
    summary.join("\n"),
    ...details,
    ...results.map(renderCitations),
  ].join("\n\n");
}
