import { harbor, type HarborInput } from "./harbor.ts";
import changed from "./harbor-changed.json" with { type: "json" };

function qualify(prefix: string, records: typeof harbor.records | typeof changed) {
  const entries = Object.entries(records).map(([id, record]) => {
    const value =
      typeof record === "object" && "result" in record
        ? { ...record, result: prefix + record.result }
        : record;
    return [prefix + id, value] as const;
  });
  return Object.fromEntries(entries);
}

const change =
  "Harbor now exposes remaining estimates alongside original estimates and explains their meaning.";
const intent =
  "Help agents account for partially completed work when planning capacity and communicate a more reliable workload forecast.";

export const harborComparison = {
  brief: `Compare two Investigations of the same Harbor planning Scenario for the developer. Each has five independent Runs. The task and agent configuration were held fixed. Runs with the same number are not paired.
Change · ${change}
Intended effect · ${intent}

Assess whether the Change achieved its intended effect. Explain what improved, what regressed, what stayed the same and any trade-offs or surprises beyond that intent. Distinguish the Experience of using Harbor from the Outcome of planning. Consider alternative explanations and limits. Help the developer decide whether to keep, revise or reconsider the Change.

Support comparative Claims with Records from both Investigations. For group-wide Claims, cite the relevant Evidence from every Run covered by that Claim. Shared responses alone do not show which actors saw them. Check the distribution across Runs and report material exceptions, including when a pattern appears unchanged.`,
  goal: harbor.goal,
  recordGuide:
    "Every Record ID starts with B. for the Baseline or C. for the Investigation after the Change. Use the full prefixed IDs in citations, including for shared responses. For example B.R1.PLAN and C.R1.PLAN belong to different actors. Within each group, " +
    harbor.recordGuide +
    " Rn.MESSAGEx is an intermediate message at client event x.",
  records: { ...qualify("B.", harbor.records), ...qualify("C.", changed) },
  comparison: { change, intent },
} satisfies HarborInput;
