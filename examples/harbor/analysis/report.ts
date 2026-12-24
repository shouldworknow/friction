import { join } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import {
  assessesChange,
  citedRecordIds,
  type AnalysisInput,
  type AnalysisResult,
  type Claim,
  type Finding,
} from "@friction/analysis";
import type { SavedComparison } from "./comparison.ts";
import type { LiveComparison } from "./live-comparison.ts";
import type { LiveInvestigation } from "./live.ts";
import { renderEvidenceGroup } from "./report/evidence.ts";
import { citation, escape } from "./report/html.ts";
import { describeLiveComparison, describeLiveInvestigation } from "./report/live.ts";
import { renderRecord } from "./report/record.ts";
import { describeBaseline, describeSavedComparison } from "./report/saved.ts";

type HarborInput = AnalysisInput &
  (
    | { kind: "baseline" }
    | { kind: "comparison"; comparison: SavedComparison }
    | LiveInvestigation
    | LiveComparison
  );

type RenderCitations = (recordIds: readonly string[]) => string;

const styles = readFileSync(new URL("./report.css", import.meta.url), "utf8");

export function renderHarborReport(analysis: AnalysisResult, input: HarborInput, source: string) {
  const { title, runs, context, linkedIds } = describeInvestigation(input);
  const renderCitations = citationsFor(input);
  const recordIds = new Set([...citedRecordIds(analysis), ...linkedIds]);

  const findings = analysis.findings.map((finding, index) =>
    renderFinding(finding, index + 1, renderCitations),
  );
  const records = Array.from(recordIds, (id) => renderRecord(id, input.records));

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <link rel="icon" href="data:,">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} · Friction</title>
  <style>${styles}</style>
</head>
<body>
  <small>Friction · ${runs} · ${escape(source)}</small>
  <h1>${title}</h1>
  ${context}
  <details>
    <summary>How to read the references</summary>
    <p>Open Evidence under a Claim and select a Record to check the analyst’s interpretation.</p>
    ${input.kind === "comparison" ? `<p>${escape(input.goal)}</p>` : ""}
    <p>${escape(input.recordGuide)}</p>
    <p>Friction checked that each reference exists. Check the cited Records to assess whether they support the Claim.</p>
  </details>
  ${renderAssessment(analysis, renderCitations)}
  ${findings.join("\n") || "<p>No Findings returned.</p>"}
  ${records.join("\n")}
</body>
</html>`;
}

function describeInvestigation(input: HarborInput) {
  if (input.kind === "baseline") return describeBaseline(input.goal);
  if (input.kind === "comparison") return describeSavedComparison(input.comparison);
  if (input.kind === "live") return describeLiveInvestigation(input);
  return describeLiveComparison(input);
}

function citationsFor(input: HarborInput): RenderCitations {
  if (input.kind !== "comparison") return (ids) => ids.map(citation).join("");

  const { evidenceByInvestigation } = input.comparison;
  return (ids) => evidenceByInvestigation(ids).map(renderEvidenceGroup).join("");
}

function renderAssessment(analysis: AnalysisResult, renderCitations: RenderCitations) {
  if (!assessesChange(analysis)) return "";

  const { assessment, recommendation } = analysis;
  return `<article><h2>Assessment</h2>${assessment.map((claim) => renderClaim(claim, renderCitations)).join("")}
  ${recommendation ? `<h2>Recommendation</h2>${renderClaim(recommendation, renderCitations)}` : ""}</article>`;
}

function renderFinding(finding: Finding, rank: number, renderCitations: RenderCitations) {
  const claims = finding.claims.map((claim) => renderClaim(claim, renderCitations));
  return `<article><h2><span>${rank}</span> ${escape(finding.title)}</h2>${claims.join("")}</article>`;
}

function renderClaim({ statement, evidence }: Claim, renderCitations: RenderCitations) {
  return `<p>${escape(statement)}</p><details>
    <summary>Evidence · ${evidence.length}</summary>${renderCitations(evidence)}</details>`;
}

type Report = { analysis: AnalysisResult; source: string; trace?: unknown };

export function saveReport(dir: string, input: HarborInput, { analysis, source, trace }: Report) {
  const html = renderHarborReport(analysis, input, source);

  saveJson(join(dir, "analysis.json"), analysis);
  if (input.kind === "live-comparison") saveJson(join(dir, "comparison.json"), input.manifest);
  if (trace) saveJson(join(dir, "trace.json"), trace);

  const report = join(dir, "report.html");
  writeFileSync(report, html);
  return report;
}

function saveJson(path: string, value: unknown) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}
