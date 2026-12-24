import type { ConditionWarning, Investigation, LiveComparison } from "../live-comparison.ts";
import type { LiveInvestigation, LiveRun } from "../live.ts";
import { citation, count, escape, recordButton } from "./html.ts";

export function describeLiveInvestigation({ goal, runs }: LiveInvestigation) {
  const runCount = count(runs.length, "Run");

  const context = `<p>${escape(goal)}</p><details class="drafts">
    <summary>Check saved drafts · ${runCount}</summary>
    <p class="note">Friction added the remaining estimates of the issues in each saved draft. Compare them with the handoff and the manager’s request.</p>
    ${taskButton("TASK")}
    ${runs.map(renderRun).join("")}
  </details>`;

  return {
    title: "Planning a cycle in Harbor",
    runs: runCount,
    context,
    linkedIds: ["TASK", ...runs.flatMap(runRecordIds)],
  };
}

export function describeLiveComparison(input: LiveComparison) {
  const { change, intent, finding } = input.manifest;
  const [baseline, after] = input.investigations;

  const context = `<p>${escape(input.goal)}</p><p><strong>Change</strong> · ${escape(change)}</p>
    ${intent ? `<p><strong>Intended effect</strong> · ${escape(intent)}</p>` : ""}
    ${finding ? `<p><strong>Motivating Finding</strong> · ${escape(finding)}</p>` : ""}
    <p>Matching Run numbers do not identify pairs.</p>
    <p>${escape(input.conditions)}</p>
    ${input.warnings.map(renderWarning).join("")}
    ${input.investigations.map(renderInvestigation).join("")}`;

  return {
    title: "Comparing cycle planning in Harbor",
    runs: count(baseline.runs.length + after.runs.length, "Run"),
    context,
    linkedIds: [
      ...input.warnings.flatMap((warning) => warning.ids),
      ...input.investigations.flatMap(investigationRecordIds),
    ],
  };
}

function renderWarning({ label, ids }: ConditionWarning) {
  if (!ids.length) return "";
  return `<details><summary>${escape(label)}</summary>${ids.map(citation).join("")}</details>`;
}

function investigationRecordIds(investigation: Investigation) {
  return [...recordedTask(investigation), ...investigation.runs.flatMap(runRecordIds)];
}

function renderInvestigation(investigation: Investigation) {
  const { label, runs } = investigation;
  return `<details class="drafts"><summary>${label} · ${count(runs.length, "Run")}</summary>
      ${recordedTask(investigation).map(taskButton).join("")}
      ${runs.map(renderRun).join("")}</details>`;
}

function recordedTask({ prefix, records }: Investigation) {
  const id = `${prefix}TASK`;
  return Object.hasOwn(records, id) ? [id] : [];
}

function taskButton(id: string) {
  return recordButton({ id, label: "Manager’s request" });
}

function runRecordIds({ plan, after, reflection, steps }: LiveRun) {
  return [plan, after, reflection, ...steps.map((step) => step.id)];
}

function renderRun({ number, drafts, plan, after, reflection, steps }: LiveRun) {
  return `<section>
    <h3>Run ${number}</h3>
    ${drafts.map(renderDraft).join("") || "<p>No draft saved</p>"}
    ${recordButton({ id: plan, label: "Handoff" })} ${recordButton({ id: after, label: "Saved state" })} ${recordButton({ id: reflection, label: "Reflection" })}
    ${steps.length ? `<details><summary>Actions and Feedback · ${steps.length}</summary>${steps.map(recordButton).join("")}</details>` : ""}
    </section>`;
}

function renderDraft({ id, work, total }: LiveRun["drafts"][number]) {
  const issues = count(work.length, "issue");
  const points = count(total, "remaining point");
  const calculation = work.map((issue) => `${escape(issue.id)} (${issue.points})`).join(" + ");
  return `<p><strong>${escape(id)} · ${issues} · ${points}</strong></p>
    ${calculation ? `<p class="note">${calculation}</p>` : ""}`;
}
