import { readFileSync } from "node:fs";
import {
  citedRecordIds,
  type AnalysisInput,
  type AnalysisResult,
  type Claim,
  type Finding,
} from "@friction/analysis";
import { evidenceText } from "./harbor.ts";
import type { EvidenceGroup, harborComparison } from "./comparison.ts";

type Comparison = typeof harborComparison.comparison;
type HarborInput = AnalysisInput & { comparison?: Comparison };

const styles = readFileSync(new URL("./report.css", import.meta.url), "utf8");

function escape(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderEvidence(id: string, records: AnalysisInput["records"]) {
  const target = "record-" + escape(id);
  const text = evidenceText(records, id);

  return `<aside popover id="${target}">
  <header>
    <strong>${escape(id)}</strong>
    <button popovertargetaction="hide" popovertarget="${target}">Close</button>
  </header>
  <pre>${escape(text)}</pre>
</aside>`;
}

function renderCitation(id: string) {
  return `<button popovertarget="record-${escape(id)}">${escape(id)}</button>`;
}

function lookupSummary(run: EvidenceGroup["byRun"][number]) {
  const parts = [
    `Run ${run.number}`,
    `${run.calls.length} lookups`,
    `${run.distinct} distinct issues`,
  ];
  if (run.repeated.length) parts.push("Repeated " + run.repeated.join(", "));
  if (run.skipped.length) parts.push("Skipped " + run.skipped.join(", "));
  return escape(parts.join(" · "));
}

function renderGroup(group: EvidenceGroup) {
  const { label, count, shared, byRun, lookups, cited } = group;
  const showHistory = cited > 8;
  const coverage = showHistory ? ` · ${cited} of ${lookups.size} lookups cited` : "";
  const heading = `<h3>${label} · ${count}${coverage}</h3>`;
  if (!showHistory && byRun.every((run) => run.ids.length <= 8)) {
    return `<section>${heading}${group.refs.map(renderCitation).join("")}</section>`;
  }

  const runs = byRun.map((run) => {
    const buttons = run.ids
      .map((id) => {
        const issue = lookups.get(id);
        return issue
          ? `<button popovertarget="record-${escape(id)}">${escape(issue)} · ${escape(id)}</button>`
          : renderCitation(id);
      })
      .join("");
    if (!showHistory && run.ids.length <= 8) return buttons;
    const records = `${run.ids.length} Records`;
    const summary = showHistory ? lookupSummary(run) : `Run ${run.number}`;
    if (!buttons) return `<p class="note">${summary} · No citations</p>`;
    return `<details><summary>${summary} <span>(${records})</span></summary>${buttons}</details>`;
  });

  return `<section>${heading}${shared.map(renderCitation).join("")}${runs.join("")}</section>`;
}

function renderClaim(claim: Claim, comparison?: Comparison) {
  const { evidence } = claim;
  const buttons = comparison
    ? comparison.groupEvidence(evidence).map(renderGroup).join("")
    : evidence.map(renderCitation).join("");
  return `<p>${escape(claim.statement)}</p><details>
    <summary>Evidence · ${evidence.length}</summary>${buttons}</details>`;
}

function renderFinding(finding: Finding, index: number, comparison?: Comparison) {
  const claims = finding.claims.map((claim) => renderClaim(claim, comparison)).join("");
  return `<article><h2><span>${index + 1}</span> ${escape(finding.title)}</h2>${claims}</article>`;
}

function renderComparison({ change, intent, capacity, baseline, after }: Comparison) {
  return `<p><strong>Change</strong> · ${escape(change)}</p>
    <p><strong>Intended effect</strong> · ${escape(intent)}</p>
    <table>
      <caption>Saved drafts · five independent Runs per group</caption>
      <thead><tr><th scope="col">Draft</th><th scope="col">Baseline</th><th scope="col">After the Change</th></tr></thead>
      <tbody>
        <tr><th scope="row">Issues</th><td>${baseline.issues}</td><td>${after.issues}</td></tr>
        <tr><th scope="row">Original points</th><td>${baseline.original}</td><td>${after.original}</td></tr>
        <tr><th scope="row">Remaining points</th><td>${baseline.remaining}</td><td>${after.remaining}</td></tr>
        <tr><th scope="row">Buffer out of ${capacity}</th><td>${baseline.buffer}</td><td>${after.buffer}</td></tr>
      </tbody>
    </table>
    <p class="note">Friction recalculated both drafts using the new remaining estimates. Baseline agents could only see original estimates. Matching Run numbers do not identify pairs.</p>`;
}

export function renderHarborReport(analysis: AnalysisResult, input: HarborInput, source: string) {
  const { comparison } = input;
  const title = comparison
    ? "Planning with remaining estimates in Harbor"
    : "Planning a cycle in Harbor";
  const context = comparison
    ? renderComparison(comparison)
    : "<p>These five Runs took place before Harbor exposed remaining estimates.</p>";
  const findings = analysis.findings
    .map((finding, index) => renderFinding(finding, index, comparison))
    .join("\n");
  const evidence = Array.from(citedRecordIds(analysis), (id) =>
    renderEvidence(id, input.records),
  ).join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} · Friction</title>
  <style>${styles}</style>
</head>
<body>
  <small>Friction · ${comparison ? 10 : 5} Runs · ${escape(source)}</small>
  <h1>${title}</h1>
  ${context}
  ${comparison ? "" : `<p>${escape(input.goal)}</p>`}
  <p>Open Evidence under a Claim and select a Record to check the analyst’s interpretation.</p>
  <details>
    <summary>How to read the references</summary>
    ${comparison ? `<p>${escape(input.goal)}</p>` : ""}
    <p>${escape(input.recordGuide)}</p>
    <p>Friction checked that each reference exists. Check the cited Records to assess whether they support the Claim.</p>
  </details>
  ${findings || "<p>No Findings returned.</p>"}
  ${evidence}
</body>
</html>`;
}
