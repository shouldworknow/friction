import * as Schema from "effect/Schema";

/** A session that can't be imported. The message tells the developer why, without quoting it. */
export class SessionRefused extends Schema.TaggedError<SessionRefused>()("SessionRefused", {
  message: Schema.String,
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
