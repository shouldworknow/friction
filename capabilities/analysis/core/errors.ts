import { SourceSize } from "@friction/sources/core";
import * as Schema from "effect/Schema";
import { AnalystName } from "./analysts.ts";

// Interfaces choose the words for each failure. None of these keeps its cause,
// because a cause can quote the Records or the analyst's answer.

/** The Workspace holds no Records to analyze. */
export class NothingToAnalyze extends Schema.TaggedError<NothingToAnalyze>()(
  "NothingToAnalyze",
  {},
) {}

/**
 * The chosen Sources hold more than one analyst session can examine. Sizes are in characters of
 * Records. `largest` leads with the biggest Sources, and leaves out the smallest of many.
 */
export class TooMuchToAnalyze extends Schema.TaggedError<TooMuchToAnalyze>()("TooMuchToAnalyze", {
  characters: Schema.Int,
  limit: Schema.Int,
  sources: Schema.Int,
  largest: Schema.Array(SourceSize),
}) {}

/** The analyst's coding agent isn't installed where the Analysis runs. */
export class AnalystUnavailable extends Schema.TaggedError<AnalystUnavailable>()(
  "AnalystUnavailable",
  { analyst: AnalystName },
) {}

/** The analyst's coding agent is too old to keep away from files outside the Analysis. */
export class AnalystOutdated extends Schema.TaggedError<AnalystOutdated>()("AnalystOutdated", {
  analyst: AnalystName,
}) {}

/** The analyst reached the time that a session gets, and Friction stopped it. */
export class AnalystTimedOut extends Schema.TaggedError<AnalystTimedOut>()("AnalystTimedOut", {
  analyst: AnalystName,
}) {}

/** Something other than its time limit ended the analyst before it answered, such as the system. */
export class AnalystStopped extends Schema.TaggedError<AnalystStopped>()("AnalystStopped", {
  analyst: AnalystName,
}) {}

/**
 * How a session ended without a usable answer, and nothing else about it. `exit` is the coding
 * agent's exit code, or the system's name for why it couldn't start, such as EACCES.
 */
const SessionEnding = Schema.Union([
  Schema.Literals(["outputLimit", "invalidOutput"]),
  Schema.Struct({ exit: Schema.Union([Schema.Int, Schema.String]) }),
]);
export type SessionEnding = typeof SessionEnding.Type;

/** The analyst's session ended without a usable answer. */
export class AnalystFailed extends Schema.TaggedError<AnalystFailed>()("AnalystFailed", {
  analyst: AnalystName,
  ending: SessionEnding,
}) {}

/** The analyst answered, but cited a Record it wasn't given or broke the form of an Analysis. */
export class AnalysisRejected extends Schema.TaggedError<AnalysisRejected>()("AnalysisRejected", {
  analyst: AnalystName,
}) {}
