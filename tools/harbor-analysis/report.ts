import { readFileSync } from "node:fs";
import {
  citedRecordIds,
  type AnalysisInput,
  type AnalysisResult,
  type Claim,
  type Finding,
} from "@friction/analysis";
import { evidenceText, type HarborInput } from "./harbor.ts";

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

function renderGroup(label: string, ids: string[]) {
  if (!ids.length) return "";

  const byRun = Map.groupBy(ids, (id) => /^[BC]\.R(\d+)\./.exec(id)?.[1] ?? "shared");
  const groups = [...byRun].map(([run, refs]) => {
    const buttons = refs.map(renderCitation).join("");
    if (run === "shared" || refs.length <= 8) return buttons;
    return `<details><summary>Run ${escape(run)} · ${refs.length} Records</summary>${buttons}</details>`;
  });

  return `<section><h3>${label} · ${ids.length}</h3>${groups.join("")}</section>`;
}

function renderClaim(claim: Claim, comparing: boolean) {
  const { evidence } = claim;
  const buttons = comparing
    ? renderGroup(
        "Baseline",
        evidence.filter((id) => id.startsWith("B.")),
      ) +
      renderGroup(
        "After the Change",
        evidence.filter((id) => id.startsWith("C.")),
      )
    : evidence.map(renderCitation).join("");
  return `<p>${escape(claim.statement)}</p><details>
    <summary>Evidence · ${evidence.length}</summary>${buttons}</details>`;
}

function renderFinding(finding: Finding, index: number, comparing: boolean) {
  const claims = finding.claims.map((claim) => renderClaim(claim, comparing)).join("");
  return `<article><h2><span>${index + 1}</span> ${escape(finding.title)}</h2>${claims}</article>`;
}

export function renderHarborReport(analysis: AnalysisResult, input: HarborInput, source: string) {
  const { comparison } = input;
  const title = comparison
    ? "Planning with remaining estimates in Harbor"
    : "Planning a cycle in Harbor";
  const context = comparison
    ? `<p><strong>Change</strong> · ${escape(comparison.change)}</p>
       <p><strong>Intended effect</strong> · ${escape(comparison.intent)}</p>
       <p>The Baseline and the Investigation after the Change each contain five independent Runs. Matching Run numbers do not identify pairs.</p>`
    : "<p>These five Runs took place before Harbor exposed remaining estimates.</p>";
  const findings = analysis.findings
    .map((finding, index) => renderFinding(finding, index, !!comparison))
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
