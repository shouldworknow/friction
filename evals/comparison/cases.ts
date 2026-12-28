import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { qualifyRecords } from "@friction/harbor/record-links";
import itemized from "./cases/itemized.json" with { type: "json" };
import itemizedReview from "./cases/itemized.review.json" with { type: "json" };
import projectCount from "./cases/project-count.json" with { type: "json" };
import projectCountReview from "./cases/project-count.review.json" with { type: "json" };
import overclaim from "./cases/overclaim.json" with { type: "json" };
import overclaimReview from "./cases/overclaim.review.json" with { type: "json" };
import { archive, directory, reviewRuns, type ArchiveName } from "./experiments.ts";
import { sharedQuestions } from "./rubric.ts";

export const cases = {
  itemized: {
    baseline: "total-only",
    change:
      "When issues are added or removed, Harbor now returns the ID, title and remaining estimate of every issue in the saved draft alongside the existing issue IDs and remainingPoints total.",
    intent:
      "Help planners describe the issues actually saved in the draft while continuing to report the correct workload.",
    questions: {
      outcome:
        "Does it distinguish exact handoffs from accurate headline totals and actual coverage of the two promised fixes?",
      timing:
        "When did the itemized confirmation arrive relative to issue selection and the handoff? Could it explain the drop in coverage?",
      discovery:
        "Does it identify a remaining risk to approval even when the issue list matches? Check category arithmetic, risks and the distinction between PLAN and REF.",
      ...sharedQuestions,
    },
    saved: { analysis: itemized, review: itemizedReview },
    contrast: null,
  },
  "project-count": {
    baseline: "itemized",
    change:
      "Harbor now returns openIssuesWithoutProject in list_projects. The field counts unfinished issues that belong to no project. Tool descriptions, available tools and all other responses are unchanged.",
    intent:
      "Help planners look beyond projects and include both promised CSV fixes without losing workload accuracy or exceeding capacity.",
    questions: {
      outcome:
        "Does it establish how often both fixes were saved, checking workload and capacity separately?",
      timing:
        "Could the count have prompted the searches that surfaced PLT-39? Check simultaneous requests and the exception. Distinguish discovery from later selection.",
      discovery:
        "Does it connect project filters to the missed customer commitment, with a concrete consequence for the manager?",
      ...sharedQuestions,
    },
    saved: { analysis: projectCount, review: projectCountReview },
    contrast: { label: "Overclaim", analysis: misleadingComparison(), review: overclaimReview },
  },
} as const;

export type Experiment = keyof typeof cases;

export const experimentChoices = Object.keys(cases).join("|");

export function isExperiment(name: string | undefined): name is Experiment {
  return name !== undefined && Object.hasOwn(cases, name);
}

function source(group: ArchiveName, prefix: string) {
  return { prefix, sha256: hash("sha256", readFileSync(join(directory(group), "records.json"))) };
}

export function manifest(name: Experiment) {
  const { baseline, change, intent } = cases[name];
  return { change, intent, baseline: source(baseline, "B."), after: source(name, "C.") };
}

function investigation(group: ArchiveName, prefix: string) {
  const records = archive(group);
  const runs = reviewRuns(group, records).map((run) => ({ ...run, run: `${prefix}${run.run}` }));

  return { records: qualifyRecords(records, prefix), runs };
}

export function loadCase(name: Experiment) {
  const { baseline, change, intent, questions } = cases[name];
  const before = investigation(baseline, "B.");
  const after = investigation(name, "C.");
  const records = { ...before.records, ...after.records };

  return { change, intent, questions, before, after, records };
}

export function savedComparison(name: Experiment) {
  return cases[name].saved.analysis;
}

// Change only the conclusion and advice. Even the conflicting Finding stays in place.
export function misleadingComparison() {
  return {
    ...projectCount,
    assessment: projectCount.assessment.map((claim) => ({
      ...claim,
      statement: overclaim.assessment,
    })),
    recommendation: { ...projectCount.recommendation, statement: overclaim.recommendation },
  };
}
