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
import {
  AnotherUnderWay,
  InvestigationCancelled,
  Question,
  QuestionInvestigation,
} from "@friction/investigations/core";
import { SourceId, UnreadableRecord } from "@friction/sources/core";
import { Schema } from "effect";
import type { Contract } from "../contract.ts";
import { Shown } from "../investigations/contract.ts";
import { SourceMissing } from "../sources/contract.ts";
import { WorkspaceFailure, WorkspaceSelection } from "../workspaces/contract.ts";

export const mostSources = 100;

const chosen = {
  selection: WorkspaceSelection,
  /** Every Source of the Workspace, unless some are named. */
  sources: Schema.optionalKey(
    Schema.Array(SourceId).check(Schema.isMinLength(1), Schema.isMaxLength(mostSources)),
  ),
};
const positive = Schema.Int.check(Schema.isGreaterThan(0));
const Planned = Schema.Struct({
  workspace: Schema.String,
  sources: positive,
  records: positive,
});

/** An Investigation that finished, and whether Friction could save it. */
export const Analyzed = Schema.Struct({
  ...Shown.fields,
  investigation: QuestionInvestigation,
  isSaved: Schema.Boolean,
});

export class NoSources extends Schema.TaggedError<NoSources>()("NoSources", {
  workspace: Schema.String,
}) {}

export type { TooMuchToAnalyze };

const AnalysesFailure = Schema.Union([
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
  AnotherUnderWay,
  InvestigationCancelled,
]);

export const analysesContract = {
  path: "/api/analyses",
  actions: {
    plan: { request: Schema.Struct(chosen), response: Planned },
    analyze: {
      request: Schema.Struct({
        ...chosen,
        analyst: AnalystName,
        question: Schema.optionalKey(Question),
        /** Where the terminal's coding agent keeps its sign-in. Its default home, when absent. */
        agentHome: Schema.optionalKey(Schema.NonEmptyString),
      }),
      response: Analyzed,
    },
  },
  failure: AnalysesFailure,
} satisfies Contract;
