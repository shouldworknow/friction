import { Criteria, RecordPage, SourceId, UnreadableRecord } from "@friction/sources/core";
import { Schema } from "effect";
import type { Contract } from "../contract.ts";
import { SourceMissing } from "../sources/contract.ts";
import { WorkspaceFailure, WorkspaceSelection } from "../workspaces/contract.ts";

const { tool, status, search } = Criteria.fields;
export const Found = Schema.Struct({ workspace: Schema.String, ...RecordPage.fields });

export const recordsContract = {
  path: "/api/records",
  actions: {
    find: {
      request: Schema.Struct({
        selection: WorkspaceSelection,
        sourceId: Schema.optionalKey(SourceId),
        tool,
        status,
        search,
        offset: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
      }),
      response: Found,
    },
  },
  failure: Schema.Union([...WorkspaceFailure.members, SourceMissing, UnreadableRecord]),
} satisfies Contract;
