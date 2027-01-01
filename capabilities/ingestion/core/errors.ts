import { SourceType } from "@friction/sources/core";
import * as Schema from "effect/Schema";

const ofAgent = { agent: SourceType };

/**
 * Why a session can't be imported. Interfaces choose the words. A reason holds only names from a
 * fixed set and line numbers, so that it can't quote the session, its path or another failure.
 */
const RefusalReason = Schema.TaggedUnion({
  /** A session is selected by its full UUID. */
  InvalidSessionId: ofAgent,
  /** The directory where the agent keeps its sessions can't be read. */
  Unsearchable: ofAgent,
  NotFound: ofAgent,
  /** Several files match the session's ID. */
  Ambiguous: ofAgent,
  /** The file found for a session's ID holds another session. */
  OtherSession: ofAgent,
  /** The path isn't absolute, or doesn't lead to a regular file that can be read. */
  UnreadableFile: ofAgent,
  TooLarge: ofAgent,
  NotUtf8: ofAgent,
  Compressed: ofAgent,
  /** Nothing in the file says which session it holds. */
  NoSession: ofAgent,
  UnreadableLine: {
    ...ofAgent,
    line: Schema.Int.check(Schema.isGreaterThan(0)),
    problem: Schema.Literals([
      "notJson",
      "otherSession",
      "noResult",
      "unsupported",
      "noHeader",
      "secondHeader",
      "turnEnded",
      "emptyTurn",
    ]),
  },
  NoCompletedTurn: {},
  /** Without its scanner for credentials, Friction can't mask a session. */
  ScannerFailed: {},
});
export type RefusalReason = typeof RefusalReason.Type;
export type LineProblem = Extract<RefusalReason, { _tag: "UnreadableLine" }>["problem"];

export class SessionRefused extends Schema.TaggedError<SessionRefused>()("SessionRefused", {
  reason: RefusalReason,
}) {}

/** The import preview expired, or another request ended it. */
export class PreviewUnavailable extends Schema.TaggedError<PreviewUnavailable>()(
  "PreviewUnavailable",
  {},
) {}

/** The import preview has no new Records at the requested position. */
export class NoSuchAddition extends Schema.TaggedError<NoSuchAddition>()("NoSuchAddition", {}) {}

/** The session to review wasn't listed since the server started, or its file is gone. */
export class SessionUnlisted extends Schema.TaggedError<SessionUnlisted>()("SessionUnlisted", {}) {}
