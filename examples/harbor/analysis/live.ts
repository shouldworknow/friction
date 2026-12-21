import { Schema } from "effect";
import { discoverFindings, type AnalysisInput } from "@friction/analysis";
import { goal } from "../scenarios/cycle-planning.ts";

const snapshot = Schema.Struct({
  cycles: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      status: Schema.String,
      issueIds: Schema.Array(Schema.String),
    }),
  ),
  issues: Schema.Array(Schema.Struct({ id: Schema.String, remainingEstimate: Schema.Number })),
});

function savedDrafts(value: unknown) {
  const { cycles, issues } = Schema.decodeUnknownSync(snapshot)(value);
  const estimates = new Map(issues.map((issue) => [issue.id, issue.remainingEstimate]));
  return cycles
    .filter((cycle) => cycle.status === "draft")
    .map((cycle) => {
      const work = cycle.issueIds.map((id) => {
        const points = estimates.get(id);
        if (points === undefined) throw new Error("Missing estimate for " + id);
        return { id, points };
      });
      const total = work.reduce((sum, issue) => sum + issue.points, 0);
      return { id: cycle.id, work, total };
    });
}

const readStep = Schema.decodeUnknownSync(Schema.Struct({ name: Schema.String }));

export function requestId(record: Schema.Json | undefined) {
  if (
    record &&
    typeof record === "object" &&
    "request" in record &&
    typeof record["request"] === "string"
  ) {
    return record["request"];
  }
  return undefined;
}

function reviewRun(records: AnalysisInput["records"], number: number) {
  const prefix = "R" + number + ".";
  const after = prefix + "AFTER";
  const steps = Object.keys(records)
    .filter((id) => id.startsWith(prefix + "STEP"))
    .map((id) => {
      const step = readStep(records[id]);
      return { id, name: step.name };
    });
  return {
    number,
    drafts: savedDrafts(records[after]),
    steps,
    after,
    plan: prefix + "PLAN",
    reflection: prefix + "REF",
  };
}

export function liveInvestigation({
  records,
  count,
}: {
  records: AnalysisInput["records"];
  count: 1 | 5;
}) {
  return {
    goal,
    kind: "live" as const,
    runs: Array.from({ length: count }, (_, i) => reviewRun(records, i + 1)),
    brief:
      count === 1
        ? "Analyze one fresh Run for the developer of Harbor."
        : "Analyze five independent Runs of one Scenario for the developer of Harbor.",
    recordGuide: [
      "TASK is the planning request. Rn identifies a Run.",
      "INTERFACE shows what Harbor advertised. Where present, REQUEST entries show the settings and tools sent to the model after adaptation.",
      "TURN parts preserve the order of text and proposed Actions. Match calls to STEP entries by ID.",
      "A blocked STEP records Friction’s intervention. A STEP with a response shows both Harbor’s reply and the Feedback returned to the actor.",
      "PLAN is the handoff. REF answers FOLLOWUP afterward.",
      "BEFORE and AFTER are independent snapshots hidden from the actor. STATUS describes execution. Check the draft separately for planning success.",
    ].join(" "),
    ...discoverFindings(records),
  };
}
