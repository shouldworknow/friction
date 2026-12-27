import * as Schema from "effect/Schema";

/** The Investigation can't be deleted before its analyst is done. */
export class InvestigationUnderWay extends Schema.TaggedError<InvestigationUnderWay>()(
  "InvestigationUnderWay",
  {},
) {}

/** The analyst examines one Investigation of a Workspace at a time. */
export class AnotherUnderWay extends Schema.TaggedError<AnotherUnderWay>()("AnotherUnderWay", {}) {}

/** Someone stopped the Investigation before its analyst was done. */
export class InvestigationCancelled extends Schema.TaggedError<InvestigationCancelled>()(
  "InvestigationCancelled",
  {},
) {}

/** The Investigation doesn't have the Finding that someone wants to check a Change against. */
export class FindingMissing extends Schema.TaggedError<FindingMissing>()("FindingMissing", {}) {}

/** Every Source that the Finding's Investigation examined has been removed. */
export class BaselineRemoved extends Schema.TaggedError<BaselineRemoved>()("BaselineRemoved", {}) {}

/** What was saved of an Investigation doesn't have the form that this version of Friction knows. */
export class UnreadableInvestigation extends Schema.TaggedError<UnreadableInvestigation>()(
  "UnreadableInvestigation",
  {},
) {}
