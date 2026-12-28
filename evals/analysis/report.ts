import { harbor } from "@friction/harbor/analysis";
import { Record } from "effect";
import { compareCitations } from "./citations.ts";
import { assertions, counts, discoveries } from "./criteria.ts";
import type { Evaluation } from "./evaluate.ts";

type Result = Evaluation & { name: string };
type Results = [Result, ...Result[]];

type Entry<Criteria> = [keyof Criteria, Criteria[keyof Criteria]];
type Discovery = Entry<typeof discoveries>;
type Count = Entry<typeof counts>;
type Assertion = Entry<typeof assertions>;

function discoveryRow(results: Results, [key, { label }]: Discovery) {
  return [label, "found", ...results.map((result) => result.review[key].status)];
}

function assertionRow(results: Results, [key, { label, records }]: Assertion) {
  const cells = results.map(({ coverage }) => {
    const assertion = coverage[key];
    if (!assertion) return "Not identified";
    const { ref, cited, missing } = assertion;
    return `${ref} · ${cited.length}/${cited.length + missing.length}`;
  });
  return [label, records, ...cells];
}

function countRow(results: Results, [key, { label }]: Count) {
  const cells = results.map((result) => {
    const { reported, outcome } = result.counts[key];
    if (!reported) return "Not extracted";
    return `${reported.value} (${outcome === "match" ? "matches" : "differs"})`;
  });
  return [label, String(results[0].counts[key].reference), ...cells];
}

function summaryTable(results: Results) {
  const rows = [
    ["Measure", "Reference", ...results.map((result) => result.name)],
    ["---", "---", ...results.map(() => "---")],
    ...Record.toEntries(discoveries).map((discovery) => discoveryRow(results, discovery)),
    ...Record.toEntries(assertions).map((assertion) => assertionRow(results, assertion)),
    ...Record.toEntries(counts).map((count) => countRow(results, count)),
    [
      "Findings / Claims / citations",
      "—",
      ...results.map(({ findings, claims, citations }) => `${findings} / ${claims} / ${citations}`),
    ],
  ];
  return rows.map((cells) => `| ${cells.join(" | ")} |`).join("\n");
}

type CitationChange = ReturnType<typeof compareCitations>["changes"][number];

function citationChange(name: string, { before, after, added, removed }: CitationChange) {
  const claim = `${name} ${after}`;
  const previously = before === after ? "" : ` (previously ${before})`;
  return [
    ...(added.length ? [`  - ${claim} added ${added.join(", ")}${previously}.`] : []),
    ...(removed.length ? [`  - ${claim} dropped ${removed.join(", ")}${previously}.`] : []),
  ];
}

function citationChanges(baseline: Result, { name, ...result }: Result) {
  const { matched, ambiguous, changes } = compareCitations(baseline, result);
  const unchanged = matched > 0 && !changes.length;
  return [
    `- ${name} · ${matched} of ${result.claims} Claims match unique statements in ${baseline.name}.`,
    ...(ambiguous ? [`  Skipped repeated statements (${ambiguous}).`] : []),
    ...(unchanged ? ["  Matching Claims cite the same Records."] : []),
    ...changes.flatMap((change) => citationChange(name, change)),
  ];
}

function citationSection([baseline, ...others]: Results) {
  if (!others.length) return [];
  return [
    `## Citation changes from ${baseline.name}`,
    others.flatMap((result) => citationChanges(baseline, result)).join("\n"),
  ];
}

function excerpt({ ref, quote }: { ref: string; quote: string }) {
  return `${ref} “${quote}”`;
}

type Judgment = { reason: string; evidence: readonly string[] };

function reviewerEvidence({ evidence }: Judgment) {
  return `Reviewer evidence · ${evidence.join(", ")}`;
}

function judgment(label: string, assessed: Judgment) {
  return [`**${label}** ${assessed.reason}`, reviewerEvidence(assessed)];
}

function discoveryNotes({ review }: Result, [key, { label }]: Discovery) {
  const discovery = review[key];
  return [
    `**${label} (${discovery.status})** ${discovery.reason}`,
    ...(discovery.source ? [excerpt(discovery.source)] : []),
    reviewerEvidence(discovery),
  ];
}

function countNotes(result: Result, [key, { label }]: Count) {
  const { reported, reference } = result.counts[key];
  if (!reported) return [];
  return [`**${label}** ${reported.value} vs ${reference} · ${excerpt(reported)}`];
}

function assertionNotes({ coverage }: Result, [key, { label, records }]: Assertion) {
  const assertion = coverage[key];
  if (!assertion) return [];
  const { reason, cited, missing } = assertion;
  return [
    `**${label}** ${excerpt(assertion)}`,
    reason,
    `${records} cited · ${cited.join(", ") || "none"}`,
    `${records} missing · ${missing.join(", ") || "none"}`,
  ];
}

function notes(result: Result) {
  const { name, review } = result;
  return [
    `## ${name}`,
    ...Record.toEntries(discoveries).flatMap((discovery) => discoveryNotes(result, discovery)),
    ...judgment("Accuracy", review.accuracy),
    ...Record.toEntries(counts).flatMap((count) => countNotes(result, count)),
    ...judgment("Evidence support", review.support),
    ...Record.toEntries(assertions).flatMap((assertion) => assertionNotes(result, assertion)),
  ];
}

export function report(results: Results) {
  return [
    "# Harbor Evaluation",
    harbor.goal,
    "Five original Runs. Reviewers identify discoveries and extract counts. Coverage shows which Records a Claim cites, even when those Records contradict it.",
    summaryTable(results),
    ...citationSection(results),
    "## What reviewers found important",
    ...results.flatMap(({ name, review }) => judgment(name, review.significance)),
    "Reviewer judgments are advisory. F2.C1 means the first Claim of the second Finding. Check quoted numbers in context and look up Record IDs in `examples/harbor/records/baseline.json`. Reviewers can cite Records the Claim omitted.",
    ...results.flatMap(notes),
  ].join("\n\n");
}
