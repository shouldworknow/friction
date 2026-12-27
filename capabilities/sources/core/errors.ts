import * as Schema from "effect/Schema";
import { SourceId } from "./source.ts";

// Interfaces choose the words for each failure. None of these keeps its cause,
// because a cause can quote the Records it came from.

/** At least one requested Source isn't in the Workspace. */
export class SourcesUnavailable extends Schema.TaggedError<SourcesUnavailable>()(
  "SourcesUnavailable",
  {},
) {}

/** How much a Source holds: the text of its Records, counted in characters. */
export const SourceSize = Schema.Struct({ id: SourceId, characters: Schema.Int });

/** The requested Sources hold more than the caller said it can take at once. Each comes with its size. */
export class SourcesTooLarge extends Schema.TaggedError<SourcesTooLarge>()("SourcesTooLarge", {
  sources: Schema.Array(SourceSize),
}) {}

/** A session that the importer prepared breaks the rules for Sources. */
export class InvalidSource extends Schema.TaggedError<InvalidSource>()("InvalidSource", {}) {}

/** The Workspace, its access or the Source changed after the preview. */
export class StalePreview extends Schema.TaggedError<StalePreview>()("StalePreview", {}) {}

/** The Workspace or the Source changed after the developer reviewed the removal. */
export class StaleRemoval extends Schema.TaggedError<StaleRemoval>()("StaleRemoval", {}) {}

export class RecordTooLarge extends Schema.TaggedError<RecordTooLarge>()("RecordTooLarge", {}) {}

/** A saved Record is missing, or isn't one this version can read. */
export class UnreadableRecord extends Schema.TaggedError<UnreadableRecord>()(
  "UnreadableRecord",
  {},
) {}

/** The cited Record's content ends before this offset, or the offset splits a character. */
export class InvalidContentOffset extends Schema.TaggedError<InvalidContentOffset>()(
  "InvalidContentOffset",
  {},
) {}

/** Saved Records couldn't be checked for credentials that are already visible. */
export class UncheckedDisclosure extends Schema.TaggedError<UncheckedDisclosure>()(
  "UncheckedDisclosure",
  {},
) {}
