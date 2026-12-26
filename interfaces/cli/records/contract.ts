import { Criteria, RecordPage, SourceId, UnreadableRecord } from "@friction/sources/core";
import { Schema } from "effect";
import { SourceMissing } from "../sources/contract.ts";
import { WorkspaceFailure, WorkspaceSelection } from "../workspaces/contract.ts";

export const recordsPath = "/api/records";
const { tool, status, search } = Criteria.fields;
export const RecordsRequest = Schema.Struct({
  action: Schema.Literal("find"),
  selection: WorkspaceSelection,
  sourceId: Schema.optionalKey(SourceId),
  tool,
  status,
  search,
  offset: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});
export type RecordsRequest = typeof RecordsRequest.Encoded;

export const Found = Schema.Struct({ workspace: Schema.String, ...RecordPage.fields });
export const RecordsFailure = Schema.Union([
  ...WorkspaceFailure.members,
  SourceMissing,
  UnreadableRecord,
]);
