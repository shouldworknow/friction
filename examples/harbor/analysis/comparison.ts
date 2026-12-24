import { findingsRequest } from "@friction/analysis";
import { groupEvidence, issueLookups, reviewLookups } from "./evidence-groups.ts";
import { harbor } from "./harbor.ts";
import { qualifyRecords } from "./record-links.ts";
import changed from "../records/changed.json" with { type: "json" };

type SavedRecords = typeof harbor.records | typeof changed;

const capacity = 30;

function draftTotals({ cycles }: SavedRecords["AFTER"]) {
  const draft = cycles.find((cycle) => cycle.id === "cycle-14");
  if (!draft) throw new Error("Expected a draft of cycle 14");

  // The Baseline has no remaining estimates, so both drafts use the later ones.
  const issues = changed.BEFORE.issues.filter((issue) => draft.issueIds.includes(issue.id));
  const original = issues.reduce((sum, issue) => sum + issue.estimate, 0);
  const remaining = issues.reduce((sum, issue) => sum + issue.remainingEstimate, 0);

  return { issues: issues.length, original, remaining, buffer: capacity - remaining };
}

function savedInvestigation(prefix: string, label: string, source: SavedRecords) {
  const records = qualifyRecords(source, prefix);
  const lookups = issueLookups(records);
  const unfinishedIssues = source.BEFORE.issues
    .filter((issue) => issue.status !== "done")
    .map((issue) => issue.id);

  const runs = [1, 2, 3, 4, 5].map((number) =>
    reviewLookups({ number, prefix: `${prefix}R${number}.` }, lookups, unfinishedIssues),
  );

  return { prefix, label, records, lookups, runs, draft: draftTotals(source.AFTER) };
}

const baseline = savedInvestigation("B.", "Baseline", harbor.records);
const after = savedInvestigation("C.", "After the Change", changed);

function evidenceByInvestigation(ids: readonly string[]) {
  return [baseline, after]
    .map((investigation) => groupEvidence(investigation, ids))
    .filter((group) => group.ids.length > 0);
}

const change =
  "Harbor now exposes remaining estimates alongside original estimates and explains their meaning.";
const intent =
  "Help agents account for partially completed work when planning capacity and communicate a more reliable workload forecast.";

export type SavedComparison = typeof harborComparison.comparison;

export const harborComparison = {
  kind: "comparison" as const,
  brief: `Compare two Investigations of the same Harbor planning Scenario for the developer. Each has five independent Runs. The task and agent configuration were held fixed. Runs with the same number are not paired.
Change · ${change}
Intended effect · ${intent}

Assess whether the Change achieved its intended effect. Explain what improved, what regressed, what stayed the same and any trade-offs or surprises beyond that intent. Distinguish the Experience of using Harbor from the Outcome of planning. Consider alternative explanations and limits. Help the developer decide whether to keep, revise or reconsider the Change.

Before aggregating, reconstruct each Run separately. Compare the work involved (including calls and distinct issues inspected), the saved draft, the handoff and the reflection. Check what the manager could know at review time. Use a common basis for quantities and distinguish recalculations from what the agents knew.

Support comparative Claims with Records from both Investigations. For group-wide Claims, cite the relevant Evidence from every Run covered by that Claim. Shared responses alone do not show which actors saw them. Check the distribution across Runs and report material exceptions, including when a pattern appears unchanged.`,
  goal: harbor.goal,
  recordGuide: `Every Record ID starts with B. for the Baseline or C. for the Investigation after the Change. Use the full prefixed IDs in citations, including for shared responses. For example B.R1.PLAN and C.R1.PLAN belong to different actors. Within each group, ${harbor.recordGuide} Rn.MESSAGEx is an intermediate message at client event x.`,
  ...findingsRequest({ ...baseline.records, ...after.records }),
  comparison: {
    change,
    intent,
    capacity,
    baseline: baseline.draft,
    after: after.draft,
    sources: {
      "B.AFTER": "Baseline draft",
      "C.AFTER": "Later draft",
      "C.BEFORE": "Issue estimates",
      "C.TASK": "Capacity",
    },
    evidenceByInvestigation,
  },
};
