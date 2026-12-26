import { PreviewUnavailable, SessionRefused, SessionUnlisted } from "@friction/ingestion/core";
import { InvestigationUnderWay, UnreadableInvestigation } from "@friction/investigations/core";
import {
  InvalidSource,
  RecordTooLarge,
  StalePreview,
  UncheckedDisclosure,
  UnreadableRecord,
} from "@friction/sources/core";
import {
  InvalidWorkspaceName,
  ProjectUnlinked,
  WorkspaceNameTaken,
  WorkspaceUnknown,
} from "@friction/workspaces/core";
import { Match, Schema } from "effect";

/** An agent's environment variable names a folder that can't be found. */
export class HomeUnresolved extends Schema.TaggedError<HomeUnresolved>()("HomeUnresolved", {
  variable: Schema.String,
}) {}

/** The session continues differently from what the Workspace has of it. */
export class SessionDiffers extends Schema.TaggedError<SessionDiffers>()("SessionDiffers", {}) {}

const Explained = Schema.Union([
  HomeUnresolved,
  InvalidSource,
  InvalidWorkspaceName,
  InvestigationUnderWay,
  PreviewUnavailable,
  ProjectUnlinked,
  RecordTooLarge,
  SessionDiffers,
  SessionRefused,
  SessionUnlisted,
  StalePreview,
  UncheckedDisclosure,
  UnreadableInvestigation,
  UnreadableRecord,
  WorkspaceNameTaken,
  WorkspaceUnknown,
]);
/** What a person can be told about. Every other failure is logged and stays private. */
export type Explained = typeof Explained.Type;
export const isExplained = Schema.is(Explained);

export const unexpected =
  "Something went wrong. Look for the error in the terminal that runs Friction.";

/** Asking for one of its records again can't help. */
export const reviewEnded = "This review ended. Reload the page to read the session again.";

export const explain = Match.typeTags<Explained, string>()({
  HomeUnresolved: ({ variable }) =>
    `Friction can’t find the folder that ${variable} names. Check it, then restart Friction.`,
  InvalidSource: () => "Friction can’t save this session, because its records don’t fit together.",
  InvalidWorkspaceName: ({ maxLength }) =>
    `Use a name of 1–${maxLength} characters, without control characters or a hyphen at the start.`,
  InvestigationUnderWay: () =>
    "It’s still under way. Wait for it, or stop the command that started it.",
  PreviewUnavailable: () => "This review ended before it was saved.",
  ProjectUnlinked: () => "This project has no workspace yet.",
  RecordTooLarge: () => "A record in this session is too large to save.",
  SessionDiffers: () =>
    "This session no longer matches what was imported from it, so nothing can be added.",
  SessionRefused: ({ message }) => message,
  SessionUnlisted: () =>
    "Friction can’t find this session any more. Look for it in the list again.",
  StalePreview: () => "The workspace, its access or the source changed since this review began.",
  UncheckedDisclosure: () =>
    "Friction couldn’t check the saved records for credentials. Try again.",
  UnreadableInvestigation: () =>
    "This version of Friction can’t read what was saved of this investigation.",
  UnreadableRecord: () => "This version of Friction can’t read one of the saved records.",
  WorkspaceNameTaken: ({ name }) => `There’s already a workspace called “${name}”.`,
  WorkspaceUnknown: ({ name }) => `There’s no workspace called “${name}”.`,
});
