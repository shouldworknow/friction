import { Schema } from "effect";
import { findingsRequest } from "@friction/analysis";
import { goal } from "../scenarios/cycle-planning.ts";

const readSnapshot = Schema.decodeUnknownSync(
  Schema.Struct({
    cycles: Schema.Array(
      Schema.Struct({
        id: Schema.String,
        status: Schema.String,
        issueIds: Schema.Array(Schema.String),
      }),
    ),
    issues: Schema.Array(Schema.Struct({ id: Schema.String, remainingEstimate: Schema.Number })),
  }),
);

function savedDrafts(record: unknown) {
  const { cycles, issues } = readSnapshot(record);
  const remaining = new Map(issues.map((issue) => [issue.id, issue.remainingEstimate]));

  function remainingWork(id: string) {
    const points = remaining.get(id);
    if (points === undefined) throw new Error(`Missing estimate for ${id}`);
    return { id, points };
  }

  const drafts = cycles.filter((cycle) => cycle.status === "draft");
  return drafts.map((draft) => {
    const work = draft.issueIds.map(remainingWork);
    const total = work.reduce((sum, issue) => sum + issue.points, 0);
    return { id: draft.id, work, total };
  });
}

const readStep = Schema.decodeUnknownSync(Schema.Struct({ name: Schema.String }));

export type LiveRun = ReturnType<typeof reviewRun>;

function reviewRun(records: Schema.JsonObject, investigationPrefix: string, number: number) {
  const prefix = `${investigationPrefix}R${number}.`;
  const after = `${prefix}AFTER`;

  const stepIds = Object.keys(records).filter((id) => id.startsWith(`${prefix}STEP`));
  const steps = stepIds.map((id) => {
    const { name } = readStep(records[id]);
    return { id, label: `${name} · ${id.slice(investigationPrefix.length)}` };
  });

  return {
    number,
    prefix,
    drafts: savedDrafts(records[after]),
    steps,
    after,
    plan: `${prefix}PLAN`,
    reflection: `${prefix}REF`,
  };
}

export const liveRecordGuide = [
  "TASK is the planning request. Rn identifies a Run.",
  "INTERFACE shows what Harbor advertised. Where present, REQUEST entries show the settings and tools sent to the model after adaptation.",
  "TURN parts preserve the order of text and proposed Actions. Match calls to STEP entries by ID. Actions proposed in the same TURN were chosen before any of their STEP results arrived.",
  "A blocked STEP records Friction’s intervention. A STEP with a response shows both Harbor’s reply and the Feedback returned to the actor.",
  "PLAN is the handoff. REF answers FOLLOWUP afterward.",
  "BEFORE and AFTER are independent snapshots hidden from the actor. STATUS describes execution. Check the draft separately for planning success.",
].join(" ");

type LiveRecords = { records: Schema.JsonObject; count: 1 | 5 };

export function reviewRuns({ records, count }: LiveRecords, prefix = "") {
  return Array.from({ length: count }, (_, index) => reviewRun(records, prefix, index + 1));
}

export type LiveInvestigation = ReturnType<typeof liveInvestigation>;

export function liveInvestigation(investigation: LiveRecords) {
  return {
    goal,
    kind: "live" as const,
    runs: reviewRuns(investigation),
    brief:
      investigation.count === 1
        ? "Analyze one fresh Run for the developer of Harbor."
        : "Analyze five independent Runs of one Scenario for the developer of Harbor.",
    recordGuide: liveRecordGuide,
    ...findingsRequest(investigation.records),
  };
}
