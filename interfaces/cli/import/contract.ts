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
import { WorkspaceFailure, WorkspaceSelection } from "../workspaces/contract.ts";

export const importPath = "/api/imports";
const uuid = Schema.String.check(Schema.isUUID());
const count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
export const ImportRequest = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("preview"),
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
  Schema.Struct({
    action: Schema.Literal("sessions"),
    type: SourceType,
    selection: WorkspaceSelection,
    agentHome: Schema.NonEmptyString,
    directory: Schema.NonEmptyString,
  }),
  Schema.Struct({ action: Schema.Literal("inspect"), previewId: uuid, offset: count }),
  Schema.Struct({ action: Schema.Literal("confirm"), previewId: uuid }),
  Schema.Struct({ action: Schema.Literal("cancel"), previewId: uuid }),
  Schema.Struct({ action: Schema.Literal("continue"), previewId: uuid }),
]);
export type ImportRequest = typeof ImportRequest.Encoded;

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
export const ImportResponse = Schema.Union([Summary, Page, Saved, Cancelled, Continued, Sessions]);
export const ImportFailure = Schema.Union([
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
