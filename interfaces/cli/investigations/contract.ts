import {
  Investigation,
  InvestigationId,
  InvestigationSummary,
  InvestigationUnderWay,
  UnreadableInvestigation,
} from "@friction/investigations/core";
import { SourceId } from "@friction/sources/core";
import { Schema } from "effect";
import { WorkspaceFailure, WorkspaceSelection } from "../workspaces/contract.ts";

export const investigationsPath = "/api/investigations";

const target = { selection: WorkspaceSelection, id: InvestigationId };
export const InvestigationsRequest = Schema.Union([
  Schema.Struct({ action: Schema.Literal("list"), selection: WorkspaceSelection }),
  Schema.Struct({ action: Schema.Literal("show"), ...target }),
  Schema.Struct({ action: Schema.Literal("delete"), ...target }),
]);
export type InvestigationsRequest = typeof InvestigationsRequest.Encoded;

export const Listed = Schema.Struct({
  workspace: Schema.String,
  investigations: Schema.Array(InvestigationSummary),
});
/** An Investigation in the Workspace that holds it, as `analyze` and `investigations show` print it. */
export const Shown = Schema.Struct({
  workspace: Schema.String,
  investigation: Investigation,
  /** The Sources it examined that have been removed since. None are when `analyze` just read them. */
  removed: Schema.optionalKey(Schema.Array(SourceId)),
});
export const Deleted = Schema.Struct({ deleted: InvestigationId });
export const InvestigationsResponse = Schema.Union([Listed, Shown, Deleted]);

export class InvestigationMissing extends Schema.TaggedError<InvestigationMissing>()(
  "InvestigationMissing",
  { workspace: Schema.String },
) {}
export const InvestigationsFailure = Schema.Union([
  ...WorkspaceFailure.members,
  InvestigationMissing,
  InvestigationUnderWay,
  UnreadableInvestigation,
]);
