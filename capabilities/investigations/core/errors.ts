import * as Schema from "effect/Schema";

/** The Investigation can't be deleted before its analyst is done. */
export class InvestigationUnderWay extends Schema.TaggedError<InvestigationUnderWay>()(
  "InvestigationUnderWay",
  {},
) {}

/** What was saved of an Investigation doesn't have the form that this version of Friction knows. */
export class UnreadableInvestigation extends Schema.TaggedError<UnreadableInvestigation>()(
  "UnreadableInvestigation",
  {},
) {}
