import { Schema } from "effect";
import type { Contract } from "../contract.ts";

export const OpenResponse = Schema.Struct({
  /** The host name that the pages are under until Friction restarts. */
  name: Schema.String.check(Schema.isPattern(/^[0-9a-f]{32}\.localhost$/)),
  /** Lets one browser in, once and soon. */
  ticket: Schema.String.check(Schema.isPattern(/^[\w-]{43}$/)),
});

export const openContract = {
  path: "/api/browser",
  actions: { open: { request: Schema.Struct({}), response: OpenResponse } },
  failure: Schema.Never,
} satisfies Contract;
