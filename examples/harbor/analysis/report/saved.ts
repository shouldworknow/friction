import type { SavedComparison } from "../comparison.ts";
import { escape, recordButton } from "./html.ts";

export function describeBaseline(goal: string) {
  return {
    title: "Planning a cycle in Harbor",
    runs: "5 Runs",
    context: `<p>These five Runs took place before Harbor exposed remaining estimates.</p><p>${escape(goal)}</p>`,
    linkedIds: [],
  };
}

export function describeSavedComparison(comparison: SavedComparison) {
  const { change, intent, capacity, baseline, after, sources } = comparison;
  const sourceButtons = Object.entries(sources).map(([id, label]) =>
    recordButton({ id, label: `${label} · ${id}` }),
  );

  const context = `<p><strong>Change</strong> · ${escape(change)}</p>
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
      ${sourceButtons.join("")}
    </details>`;

  return {
    title: "Planning with remaining estimates in Harbor",
    runs: "10 Runs",
    context,
    linkedIds: Object.keys(sources),
  };
}
