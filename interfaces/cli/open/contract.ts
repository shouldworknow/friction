import { Schema } from "effect";

export const openPath = "/api/browser";
export const OpenRequest = Schema.Struct({ action: Schema.Literal("open") });
export const OpenResponse = Schema.Struct({
  /** The host name that the pages are under until Friction restarts. */
  name: Schema.String.check(Schema.isPattern(/^[0-9a-f]{32}\.localhost$/)),
  /** Lets one browser in, once and soon. */
  ticket: Schema.String.check(Schema.isPattern(/^[\w-]{43}$/)),
});
