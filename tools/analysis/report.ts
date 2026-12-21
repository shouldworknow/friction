import { readFileSync } from "node:fs";
import {
  citedRecordIds,
  type AnalysisInput,
  type AnalysisResult,
  type Claim,
  type Finding,
} from "@friction/analysis";
import { evidenceText } from "./harbor.ts";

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

function renderClaim(claim: Claim) {
  return `<p>${escape(claim.statement)}</p><details>
    <summary>Evidence · ${claim.evidence.length}</summary>${claim.evidence.map(renderCitation).join("")}</details>`;
}

function renderFinding(finding: Finding, index: number) {
  const claims = finding.claims.map(renderClaim).join("");
  return `<article><h2><span>${index + 1}</span> ${escape(finding.title)}</h2>${claims}</article>`;
}

export function renderHarborReport(analysis: AnalysisResult, input: AnalysisInput, source: string) {
  const findings = analysis.findings.map(renderFinding).join("\n");
  const evidence = Array.from(citedRecordIds(analysis), (id) =>
    renderEvidence(id, input.records),
  ).join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Planning a cycle in Harbor · Friction</title>
  <style>${styles}</style>
</head>
<body>
  <small>Friction · 5 Runs · ${escape(source)}</small>
  <h1>Planning a cycle in Harbor</h1>
  <p>These five Runs took place before Harbor exposed remaining estimates.</p>
  <p>${escape(input.goal)}</p>
  <p>Open Evidence under a Claim and select a Record to check the analyst’s interpretation.</p>
  <details>
    <summary>How to read the references</summary>
    <p>${escape(input.recordGuide)}</p>
    <p>Friction checked that each reference exists. Check the cited Records to assess whether they support the Claim.</p>
  </details>
  ${findings || "<p>No Findings returned.</p>"}
  ${evidence}
</body>
</html>`;
}
