import { findingsRequest } from "@friction/analysis";
import { harbor } from "./harbor.ts";
import changed from "../records/changed.json" with { type: "json" };

type Records = typeof harbor.records | typeof changed;

function qualify(prefix: string, source: Records) {
  const entries = Object.entries(source).map(([id, record]) => {
    const value =
      typeof record === "object" && "result" in record
        ? { ...record, result: prefix + record.result }
        : record;
    return [prefix + id, value] as const;
  });
  return Object.fromEntries(entries);
}

function issueLookups(records: ReturnType<typeof qualify>) {
  const lookups = new Map<string, string>();
  for (const [id, value] of Object.entries(records)) {
    if (typeof value !== "object" || !("tool" in value) || value.tool !== "get_issue") continue;
    if ("issueId" in value.arguments && typeof value.arguments.issueId === "string") {
      lookups.set(id, value.arguments.issueId);
    }
  }

  return lookups;
}

function investigation(prefix: string, label: string, source: Records) {
  const records = qualify(prefix, source);
  const lookups = issueLookups(records);
  const runs = [1, 2, 3, 4, 5].map((number) => {
    const start = prefix + "R" + number + ".";
    const reads = [...lookups].filter(([id]) => id.startsWith(start));
    const calls = reads.map(([id]) => id);
    const issues = reads.map(([, issueId]) => issueId);
    const opened = new Set(issues);
    const repeated = [...opened].filter((id) => issues.indexOf(id) !== issues.lastIndexOf(id));
    const skipped = source.BEFORE.issues
      .filter((issue) => issue.status !== "done" && !opened.has(issue.id))
      .map((issue) => issue.id);

    return { number, start, calls, distinct: opened.size, repeated, skipped };
  });

  function evidence(ids: readonly string[]) {
    const refs = ids.filter((id) => id.startsWith(prefix));
    const cited = new Set(refs);
    const shared = refs.filter((id) => !runs.some((run) => id.startsWith(run.start)));
    const byRun = runs.map((run) => ({
      ...run,
      ids: refs.filter((id) => id.startsWith(run.start)),
      cited: run.calls.filter((id) => cited.has(id)).length,
    }));

    return {
      label,
      refs,
      shared,
      byRun,
      lookups,
      cited: byRun.reduce((sum, run) => sum + run.cited, 0),
    };
  }

  return { records, evidence, draft: draftTotals(source.AFTER) };
}

const capacity = 30;

function draftTotals(snapshot: typeof changed.AFTER | typeof harbor.records.AFTER) {
  const draft = snapshot.cycles.find((cycle) => cycle.id === "cycle-14");
  if (!draft) throw new Error("Expected a draft of cycle 14");
  const issues = changed.BEFORE.issues.filter((issue) => draft.issueIds.includes(issue.id));
  const original = issues.reduce((sum, issue) => sum + issue.estimate, 0);
  const remaining = issues.reduce((sum, issue) => sum + issue.remainingEstimate, 0);

  return { issues: issues.length, original, remaining, buffer: capacity - remaining };
}

const baseline = investigation("B.", "Baseline", harbor.records);
const after = investigation("C.", "After the Change", changed);

function groupEvidence(ids: readonly string[]) {
  return [baseline.evidence(ids), after.evidence(ids)].filter((group) => group.refs.length > 0);
}

export type EvidenceGroup = ReturnType<typeof groupEvidence>[number];

const change =
  "Harbor now exposes remaining estimates alongside original estimates and explains their meaning.";
const intent =
  "Help agents account for partially completed work when planning capacity and communicate a more reliable workload forecast.";

export const harborComparison = {
  kind: "comparison" as const,
  brief: `Compare two Investigations of the same Harbor planning Scenario for the developer. Each has five independent Runs. The task and agent configuration were held fixed. Runs with the same number are not paired.
Change · ${change}
Intended effect · ${intent}

Assess whether the Change achieved its intended effect. Explain what improved, what regressed, what stayed the same and any trade-offs or surprises beyond that intent. Distinguish the Experience of using Harbor from the Outcome of planning. Consider alternative explanations and limits. Help the developer decide whether to keep, revise or reconsider the Change.

Before aggregating, reconstruct each Run separately. Compare the work involved (including calls and distinct issues inspected), the saved draft, the handoff and the reflection. Check what the manager could know at review time. Use a common basis for quantities and distinguish recalculations from what the agents knew.

Support comparative Claims with Records from both Investigations. For group-wide Claims, cite the relevant Evidence from every Run covered by that Claim. Shared responses alone do not show which actors saw them. Check the distribution across Runs and report material exceptions, including when a pattern appears unchanged.`,
  goal: harbor.goal,
  recordGuide:
    "Every Record ID starts with B. for the Baseline or C. for the Investigation after the Change. Use the full prefixed IDs in citations, including for shared responses. For example B.R1.PLAN and C.R1.PLAN belong to different actors. Within each group, " +
    harbor.recordGuide +
    " Rn.MESSAGEx is an intermediate message at client event x.",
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
    groupEvidence,
  },
};
