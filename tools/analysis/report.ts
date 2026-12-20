import type { AnalysisInput, AnalysisResult, Claim, Finding } from "@friction/analysis";
import { evidenceText } from "./harbor.ts";

function escape(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderEvidence(id: string, records: AnalysisInput["records"]) {
  return `<aside popover id="record-${escape(id)}">
  <header><strong>${escape(id)}</strong><button popovertargetaction="hide" popovertarget="record-${escape(id)}">Close</button></header>
  <pre>${escape(evidenceText(records, id))}</pre></aside>`;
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

export function renderReport(analysis: AnalysisResult, input: AnalysisInput, source: string) {
  const findings = analysis.findings.map(renderFinding);
  const ids = new Set(
    analysis.findings.flatMap((finding) => finding.claims.flatMap((claim) => claim.evidence)),
  );
  const evidence = Array.from(ids, (id) => renderEvidence(id, input.records)).join("");
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Planning a cycle in Harbor · Friction</title>
<style>
body{max-width:48rem;margin:3rem auto;padding:0 5%;font:17px/1.6 system-ui;color:#203638;background:#f7f6f1}
h1,h2{font-family:Georgia,serif;font-weight:500;line-height:1.13;text-wrap:balance}
h1{font-size:clamp(2rem,6vw,3.8rem);margin:.35em 0}h2{font-size:1.8rem;margin:0}span{color:#187160;margin-right:.35em}
small,summary{font:600 .85rem/1.6 system-ui;color:#196353}small{text-transform:uppercase;letter-spacing:.07em}
article,aside{background:white;border:1px solid #d6dfdb;border-radius:12px;padding:clamp(1rem,4vw,2rem);margin-top:1.5rem}
article p{margin-bottom:.4rem}summary,button{cursor:pointer}button{background:#e5f3ed;color:#145545;font-weight:600;border:0;border-radius:5px;padding:.5rem;margin:.25rem .25rem 0 0}
button:hover{background:#cfebe0}aside{width:min(90vw,44rem);max-height:80vh;box-sizing:border-box;margin:auto;padding-top:0}
aside::backdrop{background:#10222488}header{position:sticky;top:0;background:white;display:flex;align-items:center;justify-content:space-between;padding:.8rem 0}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.55 ui-monospace,monospace}
</style>
<body><small>Friction · 5 Runs · ${escape(source)}</small><h1>Planning a cycle in Harbor</h1>
<p>These five Runs took place before Harbor exposed remaining estimates.</p>
<p>${escape(input.goal)}</p>
<p>Open Evidence under a Claim and select a Record to check the analyst’s interpretation.</p>
<details><summary>How to read the references</summary>
<p>${escape(input.recordGuide)}</p>
<p>Friction checked that each reference exists. Check the cited Records to assess whether they support the Claim.</p></details>
${findings.join("") || "<p>No Findings returned.</p>"}
${evidence}</body></html>`;
}
