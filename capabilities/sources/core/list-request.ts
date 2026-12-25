import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { parseTimestamp } from "./timestamp.ts";

const text = Schema.Trimmed.check(Schema.isNonEmpty());

const nextPage = "Where the page starts. Repeat with nextOffset until it is null.";

export const ListFilter = Schema.Struct({
  server: Schema.optionalKey(
    text.annotate({ description: "Only Sources that called this MCP server. The exact name." }),
  ),
  offset: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)).annotate({ description: nextPage }),
  ),
  from: Schema.optionalKey(
    text.annotate({
      description:
        "Only Sources active at or after this time. An ISO timestamp with a time zone, such as 2026-01-01T00:00:00Z. Leaves out Sources without times.",
    }),
  ),
  to: Schema.optionalKey(
    text.annotate({
      description:
        "Only Sources active at or before this time, written like from. Leaves out Sources without times.",
    }),
  ),
});
export type ListFilter = typeof ListFilter.Type;

/** A filter with its times in the UTC form that saved Records use. */
export type Listing = {
  readonly server?: string;
  readonly offset?: number;
  readonly from: string | undefined;
  readonly to: string | undefined;
};

export function parseListing({ from, to, ...options }: ListFilter): Result.Result<Listing, string> {
  const start = from && parseTimestamp(from);
  const end = to && parseTimestamp(to);

  if ((from && !start) || (to && !end))
    return Result.fail(
      "Use ISO timestamps with seconds, up to three fractional digits and a time zone, such as 2026-01-01T00:00:00Z. Both from and to must have a four-digit year in UTC.",
    );
  if (start && end && start > end)
    return Result.fail("The start time (from) must be at or before the end time (to).");

  return Result.succeed({ ...options, from: start, to: end });
}
