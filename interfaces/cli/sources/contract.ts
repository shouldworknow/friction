import { CitingFindings, InvestigationId } from "@friction/investigations/core";
import {
  RedactedRecord,
  SourceId,
  SourceType,
  StaleRemoval,
  UnreadableRecord,
} from "@friction/sources/core";
import { Schema } from "effect";
import type { Contract } from "../contract.ts";
import { WorkspaceSelection, WorkspaceFailure } from "../workspaces/contract.ts";

export { SourceId };
const positive = Schema.Int.check(Schema.isGreaterThan(0));
const source = Schema.Struct({
  id: SourceId,
  type: SourceType,
  externalId: Schema.String.check(Schema.isUUID()),
  startedAt: Schema.NullOr(Schema.String),
  endedAt: Schema.NullOr(Schema.String),
  servers: Schema.Array(Schema.String),
  recordCount: positive,
  /** The text of its Records, counted in characters. An Analysis takes a limited number. */
  characters: positive,
});
export const Catalog = Schema.Struct({ workspace: Schema.String, sources: Schema.Array(source) });
export const Details = Schema.Struct({ workspace: Schema.String, source });
/** A Source with the Findings that nobody could check any more without it. */
export const Removal = Schema.Struct({
  ...Details.fields,
  investigations: Schema.Array(CitingFindings),
  /** Whether an Investigation is under way, whose Findings could cite it too. */
  isUnderWay: Schema.Boolean,
});
const SourcePage = Schema.NonEmptyArray(
  Schema.Struct({
    record: RedactedRecord,
    ref: Schema.String,
    importerVersion: Schema.String,
    redactionVersion: Schema.String,
  }),
);
export const Removed = Schema.Struct({
  removed: SourceId,
  /** How many Investigations it deleted. */
  deleted: Schema.Int,
  /** Those whose Findings still cite the Source. Nothing when Friction couldn't check. */
  remaining: Schema.NullOr(Schema.Array(CitingFindings)),
});

export class SourceMissing extends Schema.TaggedError<SourceMissing>()("SourceMissing", {
  workspace: Schema.String,
}) {}

const target = { selection: WorkspaceSelection, id: SourceId };
export const sourcesContract = {
  path: "/api/sources",
  actions: {
    list: { request: Schema.Struct({ selection: WorkspaceSelection }), response: Catalog },
    describe: { request: Schema.Struct(target), response: Details },
    reviewRemoval: { request: Schema.Struct(target), response: Removal },
    remove: {
      request: Schema.Struct({
        ...target,
        recordCount: positive,
        /** What to delete with it. */
        investigations: Schema.Array(InvestigationId),
      }),
      response: Removed,
    },
    show: {
      request: Schema.Struct({ ...target, position: positive, through: positive }),
      response: SourcePage,
    },
  },
  failure: Schema.Union([
    ...WorkspaceFailure.members,
    SourceMissing,
    StaleRemoval,
    UnreadableRecord,
  ]),
} satisfies Contract;
