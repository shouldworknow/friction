import {
  Investigation,
  InvestigationId,
  InvestigationSummary,
  InvestigationUnderWay,
  UnreadableInvestigation,
} from "@friction/investigations/core";
import { SourceId } from "@friction/sources/core";
import { Schema } from "effect";
import type { Contract } from "../contract.ts";
import { WorkspaceFailure, WorkspaceSelection } from "../workspaces/contract.ts";

export const Listed = Schema.Struct({
  workspace: Schema.String,
  investigations: Schema.Array(InvestigationSummary),
});
/** An Investigation in the Workspace that holds it, as `analyze` and `investigations show` print it. */
export const Shown = Schema.Struct({
  workspace: Schema.String,
  investigation: Investigation,
  /** The Sources it examined that have been removed since. */
  removed: Schema.Array(SourceId),
});
const Deleted = Schema.Struct({ deleted: InvestigationId });

export class InvestigationMissing extends Schema.TaggedError<InvestigationMissing>()(
  "InvestigationMissing",
  { workspace: Schema.String },
) {}

const target = Schema.Struct({ selection: WorkspaceSelection, id: InvestigationId });
export const investigationsContract = {
  path: "/api/investigations",
  actions: {
    list: { request: Schema.Struct({ selection: WorkspaceSelection }), response: Listed },
    show: { request: target, response: Shown },
    delete: { request: target, response: Deleted },
  },
  failure: Schema.Union([
    ...WorkspaceFailure.members,
    InvestigationMissing,
    InvestigationUnderWay,
    UnreadableInvestigation,
  ]),
} satisfies Contract;
