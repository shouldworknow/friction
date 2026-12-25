import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { CallStatus, RecordKind, parseRecordRef, type Citation } from "./source.ts";

const positive = Schema.Int.check(Schema.isGreaterThan(0));
const nonNegative = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
const text = Schema.Trimmed.check(Schema.isNonEmpty());
const range = Schema.Struct({ from: positive, to: positive });

export const longestSearch = 4096;
export const Criteria = Schema.Struct({
  sourceIds: Schema.optionalKey(Schema.NonEmptyArray(text)),
  turns: Schema.optionalKey(range),
  positions: Schema.optionalKey(range),
  server: Schema.optionalKey(text),
  tool: Schema.optionalKey(text),
  status: Schema.optionalKey(CallStatus),
  kinds: Schema.optionalKey(Schema.NonEmptyArray(RecordKind)),
  search: Schema.optionalKey(
    Schema.String.check(Schema.isNonEmpty(), Schema.isMaxLength(longestSearch)),
  ),
});

export const ReadFilter = Schema.Struct({
  ...Criteria.fields,
  context: Schema.optionalKey(Schema.Literals(["none", "interaction", "turn"])),
  refs: Schema.optionalKey(Schema.NonEmptyArray(text)),
  offset: Schema.optionalKey(nonNegative),
  view: Schema.optionalKey(Schema.Literals(["overview", "full"])),
  contentOffset: Schema.optionalKey(nonNegative),
});
export type ReadFilter = typeof ReadFilter.Type;

export type Range = typeof range.Type;
export type Criteria = typeof Criteria.Type;
export type Context = NonNullable<ReadFilter["context"]>;
type Shown = {
  readonly context: Context;
  readonly view: NonNullable<ReadFilter["view"]>;
  readonly offset: number;
};

export type Browsing = Shown & { readonly type: "browse"; readonly criteria: Criteria };
export type Citing = Shown & {
  readonly type: "cite";
  readonly citations: readonly Citation[];
  readonly contentOffset: number;
};

export function parseRequest(filter: ReadFilter): Result.Result<Browsing | Citing, string> {
  const { refs, contentOffset, ...browsing } = filter;
  if (refs) return parseCiting({ ...filter, refs });
  if (contentOffset !== undefined) return Result.fail(contentOffsetAdvice);
  return parseBrowsing(browsing);
}

const contentOffsetAdvice = "Use contentOffset with a single ref in full view.";

function parseBrowsing(filter: Omit<ReadFilter, "refs" | "contentOffset">) {
  const { context = "none", view = "overview", offset = 0, ...criteria } = filter;
  if ([criteria.turns, criteria.positions].some((bounds) => bounds && bounds.from > bounds.to))
    return Result.fail("The start of each turn or position range must be at or before its end.");

  return Result.succeed({ type: "browse" as const, criteria, context, view, offset });
}

function parseCiting(filter: ReadFilter & { refs: readonly string[] }) {
  const { refs, contentOffset, context = "none", view = "full", offset = 0, ...criteria } = filter;
  if (Object.keys(criteria).length)
    return Result.fail("Use refs separately from sourceIds and search filters.");
  if (contentOffset !== undefined && (refs.length !== 1 || view === "overview"))
    return Result.fail(contentOffsetAdvice);

  return Result.map(parseCitations(refs), (citations) => ({
    type: "cite" as const,
    citations,
    contentOffset: contentOffset ?? 0,
    context,
    view,
    offset,
  }));
}

function parseCitations(refs: readonly string[]) {
  const citations: Citation[] = [];
  for (const ref of new Set(refs)) {
    const citation = parseRecordRef(ref);
    if (!citation)
      return Result.fail("Use the whole Record ref, including the Source ID and .R position.");
    citations.push(citation);
  }
  return Result.succeed(citations);
}
