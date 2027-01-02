import { Result, Schema } from "effect";
import { type Browsing, type Citing, Criteria } from "../core/read-request.ts";
import { longestCompactContent } from "../core/record-content.ts";
import { type Citation, parseRecordRef } from "../core/source.ts";
import { longestCompactPage } from "../operations/records.ts";
import { Advice } from "./workspace-read.ts";

const nonNegative = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
const text = Schema.Trimmed.check(Schema.isNonEmpty());
const { fields } = Criteria;

export const ReadFilter = Schema.Struct({
  sourceIds: fields.sourceIds.annotate({
    description: "Only Records of these Sources, in this order. Use IDs from list_sources.",
  }),
  turns: fields.turns.annotate({
    description: "Only Records in these turns, both ends included.",
  }),
  positions: fields.positions.annotate({
    description:
      "Only Records at these positions in their Source, both ends included. A position is the number after .R in a ref.",
  }),
  server: fields.server.annotate({
    description: "Only calls to this MCP server. The exact name.",
  }),
  tool: fields.tool.annotate({ description: "Only calls to this tool. The exact name." }),
  status: fields.status.annotate({
    description: "Only calls that completed or failed. Matches both the Action and its Feedback.",
  }),
  kinds: fields.kinds.annotate({
    description:
      "Only Records of these kinds. A request comes from the user and an agent Record is a message from the agent. An action is a tool call and feedback is its result. An omission marks an interrupted turn.",
  }),
  search: fields.search.annotate({
    description:
      "Only Records that contain this text. Literal and ignores case. Looks in messages, JSON keys and values, and server and tool names.",
  }),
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
      description: `overview shortens long content and is the default when browsing. compact is for reading many Records: up to ${longestCompactPage} on a page, each with the first ${longestCompactContent} characters of its content and without sourceId, position and timestamp. A call's two halves give counterpartRef unless they sit side by side on the page, and matched appears only when false. full is the default with refs.`,
    }),
  ),
  contentOffset: Schema.optionalKey(
    nonNegative.annotate({
      description:
        "Where to continue long content, in UTF-16 units. Only with a single ref in full view. Use nextContentOffset or a hit's contentOffset.",
    }),
  ),
});
type ReadFilter = typeof ReadFilter.Type;

export function parseReadFilter(filter: ReadFilter): Result.Result<Browsing | Citing, Advice> {
  const { refs, contentOffset, ...browsing } = filter;
  if (refs) return parseCiting({ ...filter, refs });
  if (contentOffset !== undefined) return refuse(contentOffsetAdvice);
  return parseBrowsing(browsing);
}

const refuse = (message: string) => Result.fail(new Advice({ message }));
const contentOffsetAdvice = "Use contentOffset with a single ref in full view.";

function parseBrowsing(filter: Omit<ReadFilter, "refs" | "contentOffset">) {
  const { context: surroundings = "none", view = "overview", offset = 0, ...criteria } = filter;
  if ([criteria.turns, criteria.positions].some((bounds) => bounds && bounds.from > bounds.to))
    return refuse("The start of each turn or position range must be at or before its end.");

  return Result.succeed({ type: "browse" as const, criteria, surroundings, view, offset });
}

function parseCiting(filter: ReadFilter & { refs: readonly string[] }) {
  const {
    refs,
    contentOffset,
    context: surroundings = "none",
    view = "full",
    offset = 0,
    ...criteria
  } = filter;
  if (Object.keys(criteria).length)
    return refuse("Use refs separately from sourceIds and search filters.");
  if (contentOffset !== undefined && (refs.length !== 1 || view !== "full"))
    return refuse(contentOffsetAdvice);

  return Result.map(parseCitations(refs), (citations) => ({
    type: "cite" as const,
    citations,
    contentOffset: contentOffset ?? 0,
    surroundings,
    view,
    offset,
  }));
}

function parseCitations(refs: readonly string[]) {
  const citations: Citation[] = [];
  for (const ref of new Set(refs)) {
    const citation = parseRecordRef(ref);
    if (!citation)
      return refuse("Use the whole Record ref, including the Source ID and .R position.");
    citations.push(citation);
  }
  return Result.succeed(citations);
}
