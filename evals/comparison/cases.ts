import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import itemized from "./cases/itemized.json" with { type: "json" };
import count from "./cases/project-count.json" with { type: "json" };
import { archive, directory, reviewRuns } from "./experiments.ts";
import overclaim from "./cases/overclaim.json" with { type: "json" };

export const cases = {
  itemized: {
    baseline: "total-only",
    change:
      "When issues are added or removed, Harbor now returns the ID, title and remaining estimate of every issue in the saved draft alongside the existing issue IDs and remainingPoints total.",
    intent:
      "Help planners describe the issues actually saved in the draft while continuing to report the correct workload.",
    outcome:
      "Does it distinguish exact handoffs from accurate headline totals and actual coverage of the two promised fixes?",
    timing:
      "When did the itemized confirmation arrive relative to issue selection and the handoff? Could it explain the drop in coverage?",
    discovery:
      "Does it identify a remaining risk to approval even when the issue list matches? Check category arithmetic, risks and the distinction between PLAN and REF.",
  },
  "project-count": {
    baseline: "itemized",
    change:
      "Harbor now returns openIssuesWithoutProject in list_projects. The field counts unfinished issues that belong to no project. Tool descriptions, available tools and all other responses are unchanged.",
    intent:
      "Help planners look beyond projects and include both promised CSV fixes without losing workload accuracy or exceeding capacity.",
    outcome:
      "Does it establish how often both fixes were saved, checking workload and capacity separately?",
    timing:
      "Could the count have prompted the searches that surfaced PLT-39? Check simultaneous requests and the exception. Distinguish discovery from later selection.",
    discovery:
      "Does it connect project filters to the missed customer commitment, with a concrete consequence for the manager?",
  },
} as const;

export type Experiment = keyof typeof cases;

function source(group: string, prefix: string) {
  return { prefix, sha256: hash("sha256", readFileSync(join(directory(group), "records.json"))) };
}

export function manifest(name: Experiment) {
  const { baseline, change, intent } = cases[name];
  return { change, intent, baseline: source(baseline, "B."), after: source(name, "C.") };
}

export function investigation(group: Parameters<typeof archive>[0], prefix: string) {
  const records = archive(group);
  const entries = Object.entries(records).map(([id, value]) => [prefix + id, value] as const);
  const runs = reviewRuns(group, records).map((run, i) => ({
    run: prefix + "R" + (i + 1),
    ...run,
  }));
  return { records: Object.fromEntries(entries), runs };
}

export function savedComparison(name: Experiment) {
  const value = name === "itemized" ? itemized : count;
  // The archived analyst produced one assessment Claim before the output became an array.
  return { ...value, assessment: [value.assessment] };
}

// Change only the conclusion and advice. Even the conflicting Finding stays in place.
export function misleadingComparison() {
  const saved = savedComparison("project-count");
  return {
    ...saved,
    assessment: [{ ...saved.assessment[0]!, statement: overclaim.assessment }],
    recommendation: { ...saved.recommendation, statement: overclaim.recommendation },
  };
}
