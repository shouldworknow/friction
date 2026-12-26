import {
  AnalysisRejected,
  AnalystFailed,
  AnalystOutdated,
  AnalystStopped,
  AnalystTimedOut,
  AnalystUnavailable,
  analystProducts,
  SessionFindings,
  TooMuchToAnalyze,
} from "@friction/analysis/core";
import { SourceId, UnreadableRecord } from "@friction/sources/core";
import { Schema } from "effect";
import { SourceMissing } from "../sources/contract.ts";
import { WorkspaceFailure, WorkspaceSelection } from "../workspaces/contract.ts";

export const analysesPath = "/api/analyses";

export const mostSources = 100;
export const longestQuestion = 2000;

const chosen = {
  selection: WorkspaceSelection,
  /** Every Source of the Workspace, unless some are named. */
  sources: Schema.optionalKey(
    Schema.Array(SourceId).check(Schema.isMinLength(1), Schema.isMaxLength(mostSources)),
  ),
};
export const AnalysesRequest = Schema.Union([
  Schema.Struct({ action: Schema.Literal("plan"), ...chosen }),
  Schema.Struct({
    action: Schema.Literal("analyze"),
    ...chosen,
    analyst: Schema.Literals(["codex", "claude"]),
    question: Schema.optionalKey(
      Schema.String.check(Schema.isPattern(/\S/), Schema.isMaxLength(longestQuestion)),
    ),
    /** Where the terminal's coding agent keeps its sign-in. Its default home, when absent. */
    agentHome: Schema.optionalKey(Schema.NonEmptyString),
  }),
]);
export type AnalysesRequest = typeof AnalysesRequest.Encoded;

const positive = Schema.Int.check(Schema.isGreaterThan(0));
const extent = { workspace: Schema.String, sources: positive, records: positive };
export const Planned = Schema.Struct(extent);
export const Analyzed = Schema.Struct({
  ...extent,
  analyst: Schema.Literals(Object.values(analystProducts)),
  findings: SessionFindings,
});
export const AnalysesResponse = Schema.Union([Planned, Analyzed]);

export class NoSources extends Schema.TaggedError<NoSources>()("NoSources", {
  workspace: Schema.String,
}) {}

export type { TooMuchToAnalyze };

export const AnalysesFailure = Schema.Union([
  ...WorkspaceFailure.members,
  SourceMissing,
  UnreadableRecord,
  NoSources,
  TooMuchToAnalyze,
  AnalystUnavailable,
  AnalystOutdated,
  AnalystTimedOut,
  AnalystStopped,
  AnalystFailed,
  AnalysisRejected,
]);
