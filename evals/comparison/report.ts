import { Record } from "effect";
import type { evaluate } from "./evaluate.ts";

type Result = ReturnType<typeof evaluate> & { label: string };

const row = (cells: string[]) => `| ${cells.join(" | ")} |`;

export function renderCitations({ label, citations }: Pick<Result, "label" | "citations">) {
  const lines = Object.entries(citations.rows).map(([ref, cited]) =>
    row([ref, cited.runs, cited.plans, cited.drafts, cited.steps, cited.turns]),
  );
  return [
    "<details>",
    `<summary>${label} · ${citations.distinct} distinct Records cited</summary>`,
    "",
    "Direct citations per Claim, Baseline + after the Change. Runs counts those with any cited Record, so a Claim about every Run should reach each of them. Coverage alone cannot establish support.",
    "",
    "| Claim | Runs | Handoffs | Saved states | Steps | Turns |",
    "| --- | --- | --- | --- | --- | --- |",
    ...lines,
    "",
    "</details>",
  ].join("\n");
}

function renderOutcomes({ outcomes }: Result) {
  return [
    "| Recorded outcomes | Baseline | After the Change |",
    "| --- | --- | --- |",
    row(["Exact handoff issue lists", ...outcomes.map((group) => group.exact)]),
    row(["Correct headline totals", ...outcomes.map((group) => group.totals)]),
    row(["Both promised fixes saved", ...outcomes.map((group) => group.bothFixes)]),
    row(["Calls", ...outcomes.map((group) => String(group.calls))]),
  ].join("\n");
}

type Question = keyof Result["questions"];

function renderSummary(questions: Question[], results: Result[]) {
  return [
    row(["Question", ...results.map((result) => result.label)]),
    row(["---", ...results.map(() => "---")]),
    ...questions.map((key) => row([key, ...results.map((result) => result.review[key].status)])),
  ].join("\n");
}

function renderJudgment({ label, review }: Result, key: Question) {
  const { status, source, reason, evidence } = review[key];
  const quote = source ? ` · ${source.ref} “${source.quote}”` : "";

  return [
    `**${label} · ${status}**${quote}`,
    reason,
    "<details><summary>Reviewer Evidence</summary>",
    evidence.join(", "),
    "</details>",
  ].join("\n\n");
}

export function report(saved: Result, candidate?: Result) {
  const results = candidate ? [saved, candidate] : [saved];
  const questions = Record.keys(saved.questions);
  const details = questions.flatMap((key) => [
    `## ${saved.questions[key]}`,
    ...results.map((result) => renderJudgment(result, key)),
  ]);

  return [
    `# ${saved.intent}`,
    saved.change,
    renderOutcomes(saved),
    "Independent reviewer judgments are advisory. Check the reasons and counterexamples before acting.",
    renderSummary(questions, results),
    ...details,
    ...results.map(renderCitations),
  ].join("\n\n");
}
