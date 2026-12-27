import { PreviewUnavailable, SessionRefused, SessionUnlisted } from "@friction/ingestion/core";
import {
  AnalystName,
  analystProducts,
  NothingToAnalyze,
  oldestCodex,
} from "@friction/analysis/core";
import {
  AnotherUnderWay,
  BaselineRemoved,
  FindingMissing,
  InvestigationUnderWay,
  longestQuestion,
  UnreadableInvestigation,
} from "@friction/investigations/core";
import {
  InvalidSource,
  RecordTooLarge,
  SourcesUnavailable,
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

/** The analyst's coding agent isn't installed where Friction runs. */
export class AnalystMissing extends Schema.TaggedError<AnalystMissing>()("AnalystMissing", {
  analyst: AnalystName,
}) {}

/** The analyst's coding agent can't be kept away from other files. */
export class AnalystTooOld extends Schema.TaggedError<AnalystTooOld>()("AnalystTooOld", {
  analyst: AnalystName,
}) {}

/** One analysis can't take in all that the chosen Sources hold. */
export class TooManyRecords extends Schema.TaggedError<TooManyRecords>()("TooManyRecords", {
  characters: Schema.Int,
  limit: Schema.Int,
  sources: Schema.Int,
  largest: Schema.Struct({ title: Schema.NullOr(Schema.String), characters: Schema.Int }),
}) {}

/** One analysis can't take in the Sources from before and after a change. */
export class TooManyToCompare extends Schema.TaggedError<TooManyToCompare>()("TooManyToCompare", {
  characters: Schema.Int,
  limit: Schema.Int,
}) {}

export class QuestionUnusable extends Schema.TaggedError<QuestionUnusable>()(
  "QuestionUnusable",
  {},
) {}

export class ChangeUnusable extends Schema.TaggedError<ChangeUnusable>()("ChangeUnusable", {}) {}

/** The session continues differently from what the Workspace has of it. */
export class SessionDiffers extends Schema.TaggedError<SessionDiffers>()("SessionDiffers", {}) {}

const Explained = Schema.Union([
  AnalystMissing,
  AnalystTooOld,
  AnotherUnderWay,
  BaselineRemoved,
  ChangeUnusable,
  FindingMissing,
  HomeUnresolved,
  InvalidSource,
  InvalidWorkspaceName,
  InvestigationUnderWay,
  NothingToAnalyze,
  PreviewUnavailable,
  ProjectUnlinked,
  QuestionUnusable,
  RecordTooLarge,
  SessionDiffers,
  SessionRefused,
  SessionUnlisted,
  SourcesUnavailable,
  StalePreview,
  TooManyRecords,
  TooManyToCompare,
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

const figure = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });
const millions = (characters: number) => figure.format(Math.ceil(characters / 100_000) / 10);

export const explain = Match.typeTags<Explained, string>()({
  AnalystMissing: ({ analyst }) =>
    `${analystProducts[analyst]} isn’t installed where Friction runs. Install it and sign in, or choose the other one.`,
  AnalystTooOld: ({ analyst }) =>
    `Friction can’t keep this version of ${analystProducts[analyst]} away from your other files. Update it to ${oldestCodex} or newer, or choose the other one.`,
  AnotherUnderWay: () =>
    "Another investigation is under way in this workspace. Wait for it, or stop it first.",
  BaselineRemoved: () =>
    "Every source from before the change was removed, so there’s nothing to compare with.",
  ChangeUnusable: () =>
    `Describe the change in at most ${figure.format(longestQuestion)} characters, without control characters.`,
  FindingMissing: () => "This finding is gone. Its investigation may have been deleted.",
  HomeUnresolved: ({ variable }) =>
    `Friction can’t find the folder that ${variable} names. Check it, then restart Friction.`,
  InvalidSource: () => "Friction can’t save this session, because its records don’t fit together.",
  InvalidWorkspaceName: ({ maxLength }) =>
    `Use a name of 1–${maxLength} characters, without control characters or a hyphen at the start.`,
  InvestigationUnderWay: () => "It’s still under way. Wait for it, or stop it first.",
  NothingToAnalyze: () => "Choose at least one source.",
  PreviewUnavailable: () => "This review ended before it was saved.",
  ProjectUnlinked: () => "This project has no workspace yet.",
  QuestionUnusable: () =>
    `Ask in at most ${figure.format(longestQuestion)} characters, without control characters.`,
  RecordTooLarge: () => "A record in this session is too large to save.",
  SessionDiffers: () =>
    "This session no longer matches what was imported from it, so nothing can be added.",
  SessionRefused: ({ message }) => message,
  SessionUnlisted: () =>
    "Friction can’t find this session any more. Look for it in the list again.",
  SourcesUnavailable: () =>
    "Some of these sources are gone. Reload the page to choose from those that are left.",
  StalePreview: () => "The workspace, its access or the source changed since this review began.",
  TooManyRecords: ({ characters, limit, sources, largest }) =>
    sources === 1
      ? `This source holds ${millions(characters)} million characters of records, and one analysis can examine ${millions(limit)} million.`
      : `These sources hold ${millions(characters)} million characters of records, and one analysis can examine ${millions(limit)} million. Choose fewer. The largest${largest.title === null ? "" : `, “${largest.title}”,`} holds ${figure.format(largest.characters)} characters.`,
  TooManyToCompare: ({ characters, limit }) =>
    `Together these sources hold ${millions(characters)} million characters of records, and one analysis can examine ${millions(limit)} million. Choose fewer from after the change. If that isn’t enough, investigate again with fewer sources, because all of those from before count.`,
  UncheckedDisclosure: () =>
    "Friction couldn’t check the saved records for credentials. Try again.",
  UnreadableInvestigation: () =>
    "This version of Friction can’t read what was saved of this investigation.",
  UnreadableRecord: () => "This version of Friction can’t read one of the saved records.",
  WorkspaceNameTaken: ({ name }) => `There’s already a workspace called “${name}”.`,
  WorkspaceUnknown: ({ name }) => `There’s no workspace called “${name}”.`,
});
