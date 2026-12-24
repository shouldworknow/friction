import type { EvidenceGroup, RunEvidence } from "../evidence-groups.ts";
import { citation, count, escape, recordButton } from "./html.ts";

const longList = 8;

export function renderEvidenceGroup(group: EvidenceGroup) {
  if (group.citedLookups > longList) return renderLookupHistory(group);
  if (group.runs.some((run) => run.ids.length > longList)) return renderByRun(group);

  return `<section>${heading(group)}${group.ids.map(citation).join("")}</section>`;
}

function renderLookupHistory(group: EvidenceGroup) {
  const coverage = ` · ${group.citedLookups} of ${group.lookups.size} lookups cited`;
  const runs = group.runs.map((run) => {
    const history = describeLookups(run);
    if (run.ids.length === 0) return `<p class="note">${history} · No citations</p>`;

    const partial = run.citedLookups < run.lookupIds.length;
    const runCoverage = partial ? ` · ${run.citedLookups} lookups cited` : "";
    return collapsedRun(history, `${run.ids.length} Records${runCoverage}`, runButtons(run, group));
  });

  return `<section>${heading(group, coverage)}${sharedButtons(group)}${runs.join("")}</section>`;
}

function renderByRun(group: EvidenceGroup) {
  const runs = group.runs.map((run) => {
    const buttons = runButtons(run, group);
    if (run.ids.length <= longList) return buttons;
    return collapsedRun(`Run ${run.number}`, `${run.ids.length} Records`, buttons);
  });

  return `<section>${heading(group)}${sharedButtons(group)}${runs.join("")}</section>`;
}

function heading({ label, ids }: EvidenceGroup, coverage = "") {
  return `<h3>${label} · ${count(ids.length, "Record")}${coverage}</h3>`;
}

function sharedButtons(group: EvidenceGroup) {
  return group.sharedIds.map(citation).join("");
}

function runButtons(run: RunEvidence, { lookups }: EvidenceGroup) {
  const buttons = run.ids.map((id) => {
    const issue = lookups.get(id);
    return issue ? recordButton({ id, label: `${issue} · ${id}` }) : citation(id);
  });
  return buttons.join("");
}

function collapsedRun(summary: string, contents: string, buttons: string) {
  return `<details><summary>${summary} <span>(${contents})</span></summary>${buttons}</details>`;
}

function describeLookups({ number, lookupIds, distinct, repeated, skipped }: RunEvidence) {
  const parts = [`Run ${number}`, `${lookupIds.length} lookups`, `${distinct} distinct issues`];
  if (repeated.length) parts.push(`Repeated ${repeated.join(", ")}`);
  if (skipped.length) parts.push(`Skipped ${skipped.join(", ")}`);
  return escape(parts.join(" · "));
}
