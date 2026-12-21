import { hash } from "node:crypto";
import { join } from "node:path";
import { loadCompleted } from "@friction/harbor/records";
import { Schema } from "effect";
import handoffs from "./cases/handoffs.json" with { type: "json" };

export function directory(group: string) {
  return join(import.meta.dirname, "../../examples/harbor/records", group);
}

export function archive(group: keyof typeof handoffs) {
  const dir = directory(group);
  const { count, records } = loadCompleted(dir);
  if (count !== handoffs[group].length) throw new Error("Missing handoff labels");
  return records;
}

const issue = Schema.Struct({ id: Schema.String });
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
        issues: Schema.optional(Schema.Array(issue)),
        openIssuesWithoutProject: Schema.optional(Schema.Number),
      }),
    ),
  }),
);

function history(records: Schema.JsonObject, prefix: string) {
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
  const steps = numbered("STEP").map((number) => {
    const step = readStep(records[prefix + "STEP" + number]);
    const turn = turns.get(step.id);
    if (!turn) throw new Error("Missing turn for " + prefix + "STEP" + number);
    return { ...step, number, turn };
  });
  const searches = steps.filter((step) => step.name === "list_issues");
  return {
    calls: steps.length,
    edits: steps
      .filter((step) => ["add_issues_to_cycle", "remove_issues_from_cycle"].includes(step.name))
      .map((step) => step.number),
    countTurn: steps.find(
      (step) =>
        step.name === "list_projects" && step.feedback.openIssuesWithoutProject !== undefined,
    )?.turn,
    searchTurn: searches[0]?.turn,
    foundTurn: searches.find((step) => step.feedback.issues?.some((item) => item.id === "PLT-39"))
      ?.turn,
  };
}

export function reviewRuns(group: keyof typeof handoffs, records = archive(group)) {
  return handoffs[group].map((label, index) => {
    const prefix = "R" + (index + 1) + ".";
    const plan = records[prefix + "PLAN"];
    if (typeof plan !== "string" || hash("sha256", plan) !== label.planSha256) {
      throw new Error("Handoff needs review for " + group + " " + prefix + "PLAN");
    }
    const { issues } = readBefore(records[prefix + "BEFORE"]);
    const drafts = readAfter(records[prefix + "AFTER"]).cycles.filter(
      (cycle) => cycle.status === "draft",
    );
    if (drafts.length !== 1) throw new Error("Expected one draft");
    const saved = drafts[0]!.issueIds;
    const items = issues.filter((item) => saved.includes(item.id));
    if (items.length !== saved.length) throw new Error("Unknown or duplicate issue");
    return {
      ...history(records, prefix),
      exact: label.issues.length === saved.length && saved.every((id) => label.issues.includes(id)),
      totals: label.totals,
      subtotals: label.sectionPoints?.reduce((sum, n) => sum + n, 0),
      points: items.reduce((sum, item) => sum + item.remainingEstimate, 0),
      bothFixes: saved.includes("PLT-37") && saved.includes("PLT-39"),
    };
  });
}
