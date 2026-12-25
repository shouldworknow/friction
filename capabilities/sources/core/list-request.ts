import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { parseTimestamp } from "./timestamp.ts";

const text = Schema.Trimmed.check(Schema.isNonEmpty());

export const ListFilter = Schema.Struct({
  server: Schema.optionalKey(text),
  offset: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  from: Schema.optionalKey(text),
  to: Schema.optionalKey(text),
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
