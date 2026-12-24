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

function recordsOfRun(records: Schema.JsonObject, run: string) {
  const own = Object.entries(records).flatMap(([id, record]) => {
    const [owner, name] = id.split(".");
    return owner === run && name ? [{ name, record }] : [];
  });

  const only = (kind: string) => own.find(({ name }) => name === kind)?.record;
  const numbered = (kind: string) =>
    own
      .filter(({ name }) => name.startsWith(kind))
      .map(({ name, record }) => ({ number: Number(name.slice(kind.length)), record }))
      .toSorted((a, b) => a.number - b.number);

  return {
    run,
    before: only("BEFORE"),
    after: only("AFTER"),
    plan: only("PLAN"),
    turns: numbered("TURN"),
    steps: numbered("STEP"),
  };
}

type RunRecords = ReturnType<typeof recordsOfRun>;

function stepsWithDecisionTurns({ run, turns, steps }: RunRecords) {
  // Several actions can be chosen together, before any of their results arrive.
  const turnOfAction = new Map(
    turns.flatMap(({ number, record }) =>
      readTurn(record).actions.map((action) => [action.id, number] as const),
    ),
  );

  return steps.map(({ number, record }) => {
    const step = readStep(record);
    const turn = turnOfAction.get(step.id);
    if (!turn) throw new Error(`Missing turn for ${run}.STEP${number}`);
    return { ...step, number, turn };
  });
}

function actionHistory(records: RunRecords) {
  const steps = stepsWithDecisionTurns(records);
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

function savedDraft({ before, after }: RunRecords) {
  const { cycles } = readAfter(after);
  const [draft, ...others] = cycles.filter((cycle) => cycle.status === "draft");
  if (!draft || others.length) throw new Error("Expected one draft");

  const { issueIds } = draft;
  const { issues } = readBefore(before);
  const saved = issues.filter((item) => issueIds.includes(item.id));
  if (saved.length !== issueIds.length) throw new Error("Unknown or duplicate issue");

  const points = saved.reduce((sum, item) => sum + item.remainingEstimate, 0);
  return { issueIds, points };
}

export function reviewRuns(group: ArchiveName, archived = archive(group)) {
  return handoffs[group].map((label, index) => {
    const records = recordsOfRun(archived, `R${index + 1}`);
    const { run, plan } = records;
    if (typeof plan !== "string" || hash("sha256", plan) !== label.planSha256) {
      throw new Error(`Handoff needs review for ${group} ${run}.PLAN`);
    }

    const { issueIds, points } = savedDraft(records);
    const exact =
      label.issues.length === issueIds.length && issueIds.every((id) => label.issues.includes(id));

    return {
      run,
      ...actionHistory(records),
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
  const fraction = (count: number) => `${count}/${runs.length}`;

  return {
    exact: fraction(runs.filter((run) => run.exact).length),
    totals: fraction(correctTotals.length),
    bothFixes: fraction(runs.filter((run) => run.bothFixes).length),
    calls: runs.reduce((sum, run) => sum + run.calls, 0),
  };
}
