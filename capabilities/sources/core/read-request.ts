import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { CallStatus, RecordKind, parseRecordRef, type Citation } from "./source.ts";

const positive = Schema.Int.check(Schema.isGreaterThan(0));
const nonNegative = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
const text = Schema.Trimmed.check(Schema.isNonEmpty());
const range = Schema.Struct({ from: positive, to: positive });

export const longestSearch = 4096;
export const Criteria = Schema.Struct({
  sourceIds: Schema.optionalKey(
    Schema.NonEmptyArray(text).annotate({
      description: "Only Records of these Sources, in this order. Use IDs from list_sources.",
    }),
  ),
  turns: Schema.optionalKey(
    range.annotate({ description: "Only Records in these turns, both ends included." }),
  ),
  positions: Schema.optionalKey(
    range.annotate({
      description:
        "Only Records at these positions in their Source, both ends included. A position is the number after .R in a ref.",
    }),
  ),
  server: Schema.optionalKey(
    text.annotate({ description: "Only calls to this MCP server. The exact name." }),
  ),
  tool: Schema.optionalKey(
    text.annotate({ description: "Only calls to this tool. The exact name." }),
  ),
  status: Schema.optionalKey(
    CallStatus.annotate({
      description: "Only calls that completed or failed. Matches both the Action and its Feedback.",
    }),
  ),
  kinds: Schema.optionalKey(
    Schema.NonEmptyArray(RecordKind).annotate({
      description:
        "Only Records of these kinds. A request comes from the user and an agent Record is a message from the agent. An action is a tool call and feedback is its result. An omission marks an interrupted turn.",
    }),
  ),
  search: Schema.optionalKey(
    Schema.String.check(Schema.isNonEmpty(), Schema.isMaxLength(longestSearch)).annotate({
      description:
        "Only Records that contain this text. Literal and ignores case. Looks in messages, JSON keys and values, and server and tool names.",
    }),
  ),
});

export const ReadFilter = Schema.Struct({
  ...Criteria.fields,
  context: Schema.optionalKey(
    Schema.Literals(["none", "interaction", "turn"]).annotate({
      description:
        "What to add around each match: nothing (none, the default), the other half of its call (interaction) or the rest of its turn (turn).",
    }),
  ),
  refs: Schema.optionalKey(
    Schema.NonEmptyArray(text).annotate({
      description:
        "Records to reopen by ref, such as src_<uuid>.R12, returned in this order. Use without sourceIds or filters.",
    }),
  ),
  offset: Schema.optionalKey(
    nonNegative.annotate({
      description:
        "Where the page starts. Pages vary in length, so continue with nextOffset until it is null.",
    }),
  ),
  view: Schema.optionalKey(
    Schema.Literals(["overview", "compact", "full"]).annotate({
      description:
        "overview shortens long content and is the default when browsing. compact is for reading many Records: up to 100 on a page, each with the first 200 characters of its content and without sourceId, position and timestamp. A call's two halves give counterpartRef unless they sit side by side on the page, and matched appears only when false. full is the default with refs.",
    }),
  ),
  contentOffset: Schema.optionalKey(
    nonNegative.annotate({
      description:
        "Where to continue long content, in UTF-16 units. Only with a single ref in full view. Use nextContentOffset or a hit's contentOffset.",
    }),
  ),
});
export type ReadFilter = typeof ReadFilter.Type;

export type Range = typeof range.Type;
export type Criteria = typeof Criteria.Type;
export type Context = NonNullable<ReadFilter["context"]>;
export type View = NonNullable<ReadFilter["view"]>;
type Shown = {
  readonly context: Context;
  readonly view: View;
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
  if (contentOffset !== undefined && (refs.length !== 1 || view !== "full"))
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
