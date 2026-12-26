import * as Schema from "effect/Schema";

/** The Investigation can't be deleted before its analyst is done. */
export class InvestigationUnderWay extends Schema.TaggedError<InvestigationUnderWay>()(
  "InvestigationUnderWay",
  {},
) {}
