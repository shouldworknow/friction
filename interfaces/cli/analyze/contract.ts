import {
  AnalysisRejected,
  AnalystFailed,
  AnalystName,
  AnalystOutdated,
  AnalystStopped,
  AnalystTimedOut,
  AnalystUnavailable,
  TooMuchToAnalyze,
} from "@friction/analysis/core";
import { SourceId, UnreadableRecord } from "@friction/sources/core";
import { Schema } from "effect";
import { Shown } from "../investigations/contract.ts";
import { SourceMissing } from "../sources/contract.ts";
import { WorkspaceFailure, WorkspaceSelection } from "../workspaces/contract.ts";

export const analysesPath = "/api/analyses";

export const mostSources = 100;
export const longestQuestion = 2000;
// PostgreSQL can't keep a NUL in text, and no question needs another control character.
export const plainQuestion = /^[\P{Cc}\s]*$/u;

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
    analyst: AnalystName,
    question: Schema.optionalKey(
      Schema.String.check(
        Schema.isPattern(/\S/),
        Schema.isPattern(plainQuestion),
        Schema.isMaxLength(longestQuestion),
      ),
    ),
    /** Where the terminal's coding agent keeps its sign-in. Its default home, when absent. */
    agentHome: Schema.optionalKey(Schema.NonEmptyString),
  }),
]);
export type AnalysesRequest = typeof AnalysesRequest.Encoded;

const positive = Schema.Int.check(Schema.isGreaterThan(0));
export const Planned = Schema.Struct({
  workspace: Schema.String,
  sources: positive,
  records: positive,
});
export const AnalysesResponse = Schema.Union([Planned, Shown]);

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
