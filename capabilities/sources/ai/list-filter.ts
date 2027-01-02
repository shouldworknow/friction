import { Result, Schema } from "effect";
import type { Listing } from "../core/list-request.ts";
import { parseTimestamp } from "../core/timestamp.ts";
import { Advice } from "./workspace-read.ts";

const text = Schema.Trimmed.check(Schema.isNonEmpty());

export const ListFilter = Schema.Struct({
  server: Schema.optionalKey(
    text.annotate({ description: "Only Sources that called this MCP server. The exact name." }),
  ),
  offset: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)).annotate({
      description: "Where the page starts. Repeat with nextOffset until it is null.",
    }),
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
type ListFilter = typeof ListFilter.Type;

export function parseListFilter(filter: ListFilter): Result.Result<Listing, Advice> {
  const { from, to, ...options } = filter;
  const start = from && parseTimestamp(from);
  const end = to && parseTimestamp(to);

  if ((from && !start) || (to && !end))
    return refuse(
      "Use ISO timestamps with seconds, up to three fractional digits and a time zone, such as 2026-01-01T00:00:00Z. Both from and to must have a four-digit year in UTC.",
    );
  if (start && end && start > end)
    return refuse("The start time (from) must be at or before the end time (to).");

  return Result.succeed({ ...options, from: start, to: end });
}

const refuse = (message: string) => Result.fail(new Advice({ message }));
