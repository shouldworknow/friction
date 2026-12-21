import { join } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import {
  citedRecordIds,
  type AnalysisInput,
  type AnalysisResult,
  type Claim,
  type Finding,
} from "@friction/analysis";
import { evidenceText } from "./harbor.ts";
import type { EvidenceGroup, harborComparison } from "./comparison.ts";
import type { ConditionWarning, Investigation, liveComparison } from "./live-comparison.ts";
import { type liveInvestigation, requestForRecord } from "./live.ts";

type Comparison = typeof harborComparison.comparison;
type Live = ReturnType<typeof liveInvestigation>;
type LiveComparison = ReturnType<typeof liveComparison>;
type LiveRun = Live["runs"][number];
type HarborInput = AnalysisInput &
  ({ kind: "baseline" } | { kind: "comparison"; comparison: Comparison } | Live | LiveComparison);

const styles = readFileSync(new URL("./report.css", import.meta.url), "utf8");

function escape(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderRequest(id: string, records: AnalysisInput["records"]) {
  const request = requestForRecord(records, id);
  if (!request) return "";

  if (!Object.hasOwn(records, request)) {
    return `<p>Request settings unavailable · ${escape(request)}</p>`;
  }

  return `<details><summary>Request settings · ${escape(request)}</summary>
    <pre>${escape(evidenceText(records, request))}</pre></details>`;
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
  ${renderRequest(id, records)}
</aside>`;
}

function recordButton(id: string, label: string) {
  return `<button popovertarget="record-${escape(id)}">${escape(label)}</button>`;
}

function renderCitation(id: string) {
  return recordButton(id, id);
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

const inlineLimit = 8;

function renderGroup(group: EvidenceGroup) {
  const { label, refs, shared, byRun, lookups, cited } = group;
  const showHistory = cited > inlineLimit;
  const coverage = showHistory ? ` · ${cited} of ${lookups.size} lookups cited` : "";
  const heading = `<h3>${label} · ${refs.length} ${refs.length === 1 ? "Record" : "Records"}${coverage}</h3>`;
  if (!showHistory && byRun.every((run) => run.ids.length <= inlineLimit)) {
    return `<section>${heading}${refs.map(renderCitation).join("")}</section>`;
  }

  const runs = byRun.map((run) => {
    const buttons = run.ids
      .map((id) => {
        const issue = lookups.get(id);
        return issue ? recordButton(id, issue + " · " + id) : renderCitation(id);
      })
      .join("");
    if (!showHistory && run.ids.length <= inlineLimit) return buttons;
    const records = `${run.ids.length} Records`;
    const runCoverage =
      showHistory && run.cited < run.calls.length ? ` · ${run.cited} lookups cited` : "";
    const summary = showHistory ? lookupSummary(run) : `Run ${run.number}`;
    if (!buttons) return `<p class="note">${summary} · No citations</p>`;
    return `<details><summary>${summary} <span>(${records}${runCoverage})</span></summary>${buttons}</details>`;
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

function renderComparison({ change, intent, capacity, baseline, after, sources }: Comparison) {
  const buttons = Object.entries(sources).map(([id, label]) =>
    recordButton(id, label + " · " + id),
  );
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
    <p class="note">Friction recalculated both drafts using the new remaining estimates. Baseline agents could only see original estimates.</p>
    <details>
      <summary>Check the calculation</summary>
      <p>For each draft, add the remaining estimates of its assigned issues and subtract that total from the team’s capacity. The two groups used the same backlog. Matching Run numbers do not identify pairs.</p>
      ${buttons.join("")}
    </details>`;
}

function renderDraft({ id, work, total }: LiveRun["drafts"][number]) {
  const count = work.length === 1 ? "1 issue" : work.length + " issues";
  const points = total === 1 ? "1 remaining point" : total + " remaining points";
  const calculation = work.map((issue) => escape(issue.id) + " (" + issue.points + ")").join(" + ");
  return `<p><strong>${escape(id)} · ${count} · ${points}</strong></p>
    ${calculation ? `<p class="note">${calculation}</p>` : ""}`;
}

function renderRun(run: LiveRun, link: typeof recordButton) {
  const actions = run.steps.map(({ id, name }) => link(id, name + " · " + id));
  return `<section>
    <h3>Run ${run.number}</h3>
    ${run.drafts.map(renderDraft).join("") || "<p>No draft saved</p>"}
    ${link(run.plan, "Handoff")} ${link(run.after, "Saved state")} ${link(run.reflection, "Reflection")}
    ${actions.length ? `<details><summary>Actions and Feedback · ${actions.length}</summary>${actions.join("")}</details>` : ""}
    </section>`;
}

function runCount(count: number) {
  return count === 1 ? "1 Run" : count + " Runs";
}

function renderAssessment(analysis: AnalysisResult) {
  if (!("assessment" in analysis)) return "";

  const claims = analysis.assessment.map((claim) => renderClaim(claim)).join("");
  const recommendation = analysis.recommendation
    ? `<h2>Recommendation</h2>${renderClaim(analysis.recommendation)}`
    : "";

  return `<article><h2>Assessment</h2>${claims}
  ${recommendation}</article>`;
}

function renderInvestigation(investigation: Investigation, link: typeof recordButton) {
  const { label, runs, prefix, records } = investigation;
  const linkRecord = (id: string, text: string) => link(prefix + id, text);
  const task = Object.hasOwn(records, prefix + "TASK")
    ? linkRecord("TASK", "Manager’s request")
    : "";
  const drafts = runs.map((run) => renderRun(run, linkRecord)).join("");

  return `<details class="drafts"><summary>${label} · ${runCount(runs.length)}</summary>
      ${task}
      ${drafts}</details>`;
}

function renderConditionWarning(warning: ConditionWarning, link: typeof recordButton) {
  if (!warning.ids.length) return "";

  const buttons = warning.ids.map((id) => link(id, id)).join("");
  return `<details><summary>${escape(warning.label)}</summary>${buttons}</details>`;
}

function renderLiveComparison(input: LiveComparison, link: typeof recordButton) {
  const { change, intent, finding } = input.manifest;
  const [baseline, after] = input.investigations;
  const runs = runCount(baseline.runs.length + after.runs.length);

  const investigations = input.investigations.map((source) => renderInvestigation(source, link));
  const warnings = input.warnings.map((warning) => renderConditionWarning(warning, link));

  const context = `<p>${escape(input.goal)}</p><p><strong>Change</strong> · ${escape(change)}</p>
    ${intent ? `<p><strong>Intended effect</strong> · ${escape(intent)}</p>` : ""}
    ${finding ? `<p><strong>Motivating Finding</strong> · ${escape(finding)}</p>` : ""}
    <p>Matching Run numbers do not identify pairs.</p>
    <p>${escape(input.conditions)}</p>
    ${warnings.join("")}
    ${investigations.join("")}`;

  return { runs, context };
}

function reportContext(input: HarborInput, ids: Set<string>) {
  const goal = `<p>${escape(input.goal)}</p>`;
  if (input.kind === "comparison") {
    for (const id of Object.keys(input.comparison.sources)) ids.add(id);
    return { runs: "10 Runs", context: renderComparison(input.comparison) };
  }
  if (input.kind === "baseline") {
    return {
      runs: "5 Runs",
      context:
        "<p>These five Runs took place before Harbor exposed remaining estimates.</p>" + goal,
    };
  }

  function link(id: string, label: string) {
    ids.add(id);
    return recordButton(id, label);
  }

  if (input.kind === "live-comparison") {
    return renderLiveComparison(input, link);
  }

  const runs = runCount(input.runs.length);
  const context = `${goal}<details class="drafts">
    <summary>Check saved drafts · ${runs}</summary>
    <p class="note">Friction added the remaining estimates of the issues in each saved draft. Compare them with the handoff and the manager’s request.</p>
    ${link("TASK", "Manager’s request")}
    ${input.runs.map((run) => renderRun(run, link)).join("")}
  </details>`;
  return { runs, context };
}

const reportTitles = {
  baseline: "Planning a cycle in Harbor",
  live: "Planning a cycle in Harbor",
  comparison: "Planning with remaining estimates in Harbor",
  "live-comparison": "Comparing cycle planning in Harbor",
};

export function renderHarborReport(analysis: AnalysisResult, input: HarborInput, source: string) {
  const title = reportTitles[input.kind];
  const comparison = input.kind === "comparison" ? input.comparison : undefined;
  const ids = citedRecordIds(analysis);
  const { runs, context } = reportContext(input, ids);

  const findings = analysis.findings
    .map((finding, index) => renderFinding(finding, index, comparison))
    .join("\n");

  const evidence = Array.from(ids, (id) => renderEvidence(id, input.records)).join("\n");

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
    ${comparison ? `<p>${escape(input.goal)}</p>` : ""}
    <p>${escape(input.recordGuide)}</p>
    <p>Friction checked that each reference exists. Check the cited Records to assess whether they support the Claim.</p>
  </details>
  ${renderAssessment(analysis)}
  ${findings || "<p>No Findings returned.</p>"}
  ${evidence}
</body>
</html>`;
}

function saveJson(path: string, value: unknown) {
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n");
}

export function saveReport(
  dir: string,
  input: HarborInput,
  analysis: AnalysisResult,
  source: string,
  trace: unknown,
) {
  const html = renderHarborReport(analysis, input, source);
  const report = join(dir, "report.html");

  saveJson(join(dir, "analysis.json"), analysis);
  if (input.kind === "live-comparison") saveJson(join(dir, "comparison.json"), input.manifest);
  if (trace) saveJson(join(dir, "trace.json"), trace);
  writeFileSync(report, html);

  return report;
}
