import { NoSuchAddition, PreviewUnavailable, SessionRefused } from "@friction/ingestion/core";
import {
  InvalidSource,
  RecordTooLarge,
  RedactedRecord,
  SourceType,
  StalePreview,
  UncheckedDisclosure,
  UnreadableRecord,
} from "@friction/sources/core";
import { Schema } from "effect";
import type { Contract } from "../contract.ts";
import { WorkspaceFailure, WorkspaceSelection } from "../workspaces/contract.ts";

const uuid = Schema.String.check(Schema.isUUID());
const count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
export const Summary = Schema.Struct({
  workspace: Schema.String,
  clients: Schema.Array(Schema.String),
  type: SourceType,
  sessionId: uuid,
  servers: Schema.Array(Schema.String),
  completedTurns: count,
  omittedTurns: Schema.Array(count),
  pendingTurns: Schema.Array(count),
  outcome: Schema.Literals(["created", "appended", "duplicate", "conflict"]),
  sourceId: Schema.NullOr(Schema.String),
  disclosureRefs: Schema.Array(Schema.String),
  added: count,
  previewId: Schema.NullOr(uuid),
});
export const Page = Schema.Struct({
  position: Schema.Int,
  records: Schema.NonEmptyArray(RedactedRecord),
});
export const Sessions = Schema.Struct({
  workspace: Schema.String,
  sessions: Schema.Array(
    Schema.Struct({
      path: Schema.NonEmptyString,
      changedAt: Schema.String,
      completedTurns: count,
      request: Schema.NullOr(Schema.String),
    }),
  ),
  leftOut: count,
  older: Schema.Boolean,
});
export const Saved = Schema.Struct({ sourceId: Schema.String, added: count });
const Cancelled = Schema.Struct({ cancelled: Schema.Boolean });
const Continued = Schema.Struct({ active: Schema.Boolean });
const ImportFailure = Schema.Union([
  ...WorkspaceFailure.members,
  InvalidSource,
  NoSuchAddition,
  PreviewUnavailable,
  RecordTooLarge,
  SessionRefused,
  StalePreview,
  UncheckedDisclosure,
  UnreadableRecord,
]);

const openPreview = Schema.Struct({ previewId: uuid });
export const importContract = {
  path: "/api/imports",
  actions: {
    preview: {
      request: Schema.Struct({
        type: SourceType,
        selection: WorkspaceSelection,
        transcript: Schema.Union([
          Schema.Struct({
            type: Schema.tagDefaultOmit("session"),
            sessionId: uuid,
            agentHome: Schema.NonEmptyString,
          }),
          Schema.Struct({ type: Schema.tagDefaultOmit("file"), path: Schema.NonEmptyString }),
        ]),
      }),
      response: Summary,
    },
    sessions: {
      request: Schema.Struct({
        type: SourceType,
        selection: WorkspaceSelection,
        agentHome: Schema.NonEmptyString,
        directory: Schema.NonEmptyString,
      }),
      response: Sessions,
    },
    inspect: { request: Schema.Struct({ previewId: uuid, offset: count }), response: Page },
    confirm: { request: openPreview, response: Saved },
    cancel: { request: openPreview, response: Cancelled },
    continue: { request: openPreview, response: Continued },
  },
  failure: ImportFailure,
} satisfies Contract;
