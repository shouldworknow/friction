import { hash } from "node:crypto";
import { join } from "node:path";
import { loadCompleted } from "@friction/harbor/records";
import { Schema } from "effect";
import handoffs from "./cases/handoffs.json" with { type: "json" };

export type ArchiveName = keyof typeof handoffs;

export function directory(group: ArchiveName) {
  return join(import.meta.dirname, "../../examples/harbor/records", group);
}

export function archive(group: ArchiveName) {
  const dir = directory(group);
  const { count, records } = loadCompleted(dir);

  if (count !== handoffs[group].length) throw new Error("Missing handoff labels");
  return records;
}

const issueSummary = Schema.Struct({ id: Schema.String });

const readBefore = Schema.decodeUnknownSync(
  Schema.Struct({
    issues: Schema.Array(Schema.Struct({ id: Schema.String, remainingEstimate: Schema.Number })),
  }),
);

const readAfter = Schema.decodeUnknownSync(
  Schema.Struct({
    cycles: Schema.Array(
      Schema.Struct({ status: Schema.String, issueIds: Schema.Array(Schema.String) }),
    ),
  }),
);

const readTurn = Schema.decodeUnknownSync(
  Schema.Struct({ actions: Schema.Array(Schema.Struct({ id: Schema.String })) }),
);

const readStep = Schema.decodeUnknownSync(
  Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    isError: Schema.Literal(false),
    feedback: Schema.fromJsonString(
      Schema.Struct({
        issues: Schema.optional(Schema.Array(issueSummary)),
        openIssuesWithoutProject: Schema.optional(Schema.Number),
      }),
    ),
  }),
);

function stepsWithDecisionTurns(records: Schema.JsonObject, prefix: string) {
  const numbered = (kind: string) =>
    Object.keys(records)
      .filter((key) => key.startsWith(prefix + kind))
      .map((key) => Number(key.slice(prefix.length + kind.length)))
      .toSorted((a, b) => a - b);

  // Several actions can be chosen together, before any of their results arrive.
  const turns = new Map<string, number>();
  for (const turn of numbered("TURN")) {
    for (const action of readTurn(records[prefix + "TURN" + turn]).actions)
      turns.set(action.id, turn);
  }

  return numbered("STEP").map((number) => {
    const step = readStep(records[prefix + "STEP" + number]);
    const turn = turns.get(step.id);
    if (!turn) throw new Error("Missing turn for " + prefix + "STEP" + number);
    return { ...step, number, turn };
  });
}

function actionHistory(records: Schema.JsonObject, prefix: string) {
  const steps = stepsWithDecisionTurns(records, prefix);
  const searches = steps.filter((step) => step.name === "list_issues");
  const projectCount = steps.find(
    (step) => step.name === "list_projects" && step.feedback.openIssuesWithoutProject !== undefined,
  );
  const searchReturningTimezoneFix = searches.find((step) =>
    step.feedback.issues?.some((issue) => issue.id === "PLT-39"),
  );

  const edits = steps.filter(
    (step) => step.name === "add_issues_to_cycle" || step.name === "remove_issues_from_cycle",
  );

  return {
    calls: steps.length,
    edits: edits.map((step) => step.number),
    countTurn: projectCount?.turn,
    searchTurn: searches[0]?.turn,
    foundTurn: searchReturningTimezoneFix?.turn,
  };
}

function savedDraft(records: Schema.JsonObject, prefix: string) {
  const { cycles } = readAfter(records[prefix + "AFTER"]);
  const [draft, ...others] = cycles.filter((cycle) => cycle.status === "draft");
  if (!draft || others.length) throw new Error("Expected one draft");

  const { issueIds } = draft;
  const { issues } = readBefore(records[prefix + "BEFORE"]);
  const saved = issues.filter((item) => issueIds.includes(item.id));
  if (saved.length !== issueIds.length) throw new Error("Unknown or duplicate issue");

  const points = saved.reduce((sum, item) => sum + item.remainingEstimate, 0);
  return { issueIds, points };
}

export function reviewRuns(group: ArchiveName, records = archive(group)) {
  return handoffs[group].map((label, index) => {
    const prefix = "R" + (index + 1) + ".";
    const plan = records[prefix + "PLAN"];
    if (typeof plan !== "string" || hash("sha256", plan) !== label.planSha256) {
      throw new Error("Handoff needs review for " + group + " " + prefix + "PLAN");
    }

    const { issueIds, points } = savedDraft(records, prefix);
    const exact =
      label.issues.length === issueIds.length && issueIds.every((id) => label.issues.includes(id));

    return {
      ...actionHistory(records, prefix),
      exact,
      totals: label.totals,
      subtotals: label.sectionPoints?.reduce((sum, n) => sum + n, 0),
      points,
      bothFixes: issueIds.includes("PLT-37") && issueIds.includes("PLT-39"),
    };
  });
}

export function summarizeRuns(runs: ReturnType<typeof reviewRuns>) {
  const correctTotals = runs.filter(
    (run) => run.totals.length === 1 && run.totals[0] === run.points,
  );
  const fraction = (count: number) => count + "/" + runs.length;

  return {
    exact: fraction(runs.filter((run) => run.exact).length),
    totals: fraction(correctTotals.length),
    bothFixes: fraction(runs.filter((run) => run.bothFixes).length),
    calls: runs.reduce((sum, run) => sum + run.calls, 0),
  };
}
