import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { CallStatus, RedactionCategory, parseRecordRef, type RedactedRecord } from "./source.ts";
import { searchRecord } from "./record-search.ts";
import { presentContent } from "./record-content.ts";

const positive = Schema.Int.check(Schema.isGreaterThan(0));
const offset = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
const text = Schema.Trimmed.check(Schema.isNonEmpty());
const range = Schema.Struct({ from: positive, to: positive });
const recordKind = Schema.Literals(["agent", "request", "action", "feedback", "omission"]);
const selectors = {
  sourceIds: Schema.optionalKey(Schema.NonEmptyArray(text)),
  turns: Schema.optionalKey(range),
  positions: Schema.optionalKey(range),
  server: Schema.optionalKey(text),
  tool: Schema.optionalKey(text),
  status: Schema.optionalKey(CallStatus),
  kinds: Schema.optionalKey(Schema.NonEmptyArray(recordKind)),
  search: Schema.optionalKey(Schema.String.check(Schema.isNonEmpty(), Schema.isMaxLength(4096))),
};
export const ReadFilter = Schema.Struct({
  ...selectors,
  context: Schema.optionalKey(Schema.Literals(["none", "interaction", "turn"])),
  refs: Schema.optionalKey(Schema.NonEmptyArray(text)),
  offset: Schema.optionalKey(offset),
  view: Schema.optionalKey(Schema.Literals(["overview", "full"])),
  contentOffset: Schema.optionalKey(offset),
});
export type ReadFilter = typeof ReadFilter.Type;
const entry = Schema.Struct({
  ref: text,
  sourceId: text,
  kind: recordKind,
  turn: positive,
  position: positive,
  matched: Schema.Boolean,
  phase: Schema.optionalKey(text),
  timestamp: Schema.optionalKey(text),
  server: Schema.optionalKey(text),
  tool: Schema.optionalKey(text),
  status: Schema.optionalKey(CallStatus),
  counterpartRef: Schema.optionalKey(text),
  redactionCategories: Schema.optionalKey(Schema.Array(RedactionCategory)),
  content: Schema.String,
  hits: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        field: Schema.Literals(["content", "server", "tool"]),
        excerpt: Schema.String,
        contentOffset: Schema.optionalKey(offset),
      }),
    ),
  ),
  moreHits: Schema.optionalKey(Schema.Boolean),
  shortened: Schema.optionalKey(Schema.Literal(true)),
  truncated: Schema.optionalKey(Schema.Literal(true)),
  originalBytes: Schema.optionalKey(offset),
  contentOffset: Schema.optionalKey(offset),
  nextContentOffset: Schema.optionalKey(positive),
});
export const RecordPage = Schema.Struct({
  total: offset,
  matchCount: offset,
  nextOffset: Schema.NullOr(offset),
  records: Schema.Array(
    Schema.Union([entry, Schema.Struct({ ref: text, unavailable: Schema.Literal(true) })]),
  ),
});

/** The Records a filter cites, if any, or how to correct a filter that can't be used. */
export function citationsIn(filter: ReadFilter): Result.Result<Citation[] | undefined, string> {
  const { refs, contentOffset, view, turns, positions } = filter;
  if (refs && Object.keys(selectors).some((key) => Object.hasOwn(filter, key)))
    return Result.fail("Use refs separately from sourceIds and search filters.");
  if (contentOffset !== undefined && (refs?.length !== 1 || view === "overview"))
    return Result.fail("Use contentOffset with a single ref in full view.");
  if ([turns, positions].some((bounds) => bounds && bounds.from > bounds.to))
    return Result.fail("The start of each turn or position range must be at or before its end.");
  return refs ? parseCitations(refs) : Result.succeed(undefined);
}

export type Citation = { id: string; position: number };

function parseCitations(refs: readonly string[]) {
  const citations: Citation[] = [];
  for (const ref of new Set(refs)) {
    const citation = parseRecordRef(ref);
    if (!citation)
      return Result.fail(
        "Use the enclosing Record ref from read_records, including the Source ID and .R position.",
      );
    citations.push(citation);
  }
  return Result.succeed(citations);
}

type Identity = { sourceId: string; position: number; turn: number; kind: RedactedRecord["kind"] };
type Header = Identity & {
  server: string | null;
  tool: string | null;
  status: typeof CallStatus.Type | null;
  actionPosition: number | null;
};
type Interaction = {
  server: string;
  tool: string;
  status: typeof CallStatus.Type;
  counterpartRef: string;
};
export type Located = Identity & { ref: string; interaction?: Interaction };

// Exact reads can skip unrelated positions between an Action and its Feedback.
function locate(rows: Header[]) {
  const located: Located[] = [];
  const actions = new Map<number, { item: Located; server: string; tool: string }>();
  for (const { sourceId, position, kind, turn, actionPosition, status, server, tool } of rows) {
    const item: Located = { sourceId, position, kind, turn, ref: sourceId + ".R" + position };
    if (server && tool) actions.set(position, { item, server, tool });
    if (actionPosition && status) {
      const action = actions.get(actionPosition);
      if (!action) return undefined;
      const pair = { server: action.server, tool: action.tool, status };
      action.item.interaction = { ...pair, counterpartRef: item.ref };
      item.interaction = { ...pair, counterpartRef: action.item.ref };
      actions.delete(actionPosition);
    }
    located.push(item);
  }
  return located;
}

export function indexRecords(rows: readonly Header[], sourceIds?: readonly string[]) {
  const sources = Map.groupBy(rows, (row) => row.sourceId);
  const ids = sourceIds ? new Set(sourceIds) : sources.keys();
  const result: Located[] = [];
  for (const id of ids) {
    const group = sources.get(id);
    if (!group) return undefined;
    const items = locate(group);
    if (!items) return undefined;
    for (const item of items) result.push(item);
  }
  return result;
}

function within(n: number, bounds: typeof range.Type | undefined) {
  return !bounds || (bounds.from <= n && n <= bounds.to);
}

export function matches(item: Located, filter: ReadFilter) {
  for (const field of ["server", "tool", "status"] as const) {
    if (filter[field] && item.interaction?.[field] !== filter[field]) return false;
  }
  if (filter.kinds && !filter.kinds.includes(item.kind)) return false;
  return within(item.turn, filter.turns) && within(item.position, filter.positions);
}

type Unavailable = { ref: string; unavailable: true };
export type Selected = (Located & { matched: boolean }) | Unavailable;

function groupKey(item: Located, context: ReadFilter["context"]) {
  if (context === "turn") return item.sourceId + ".T" + item.turn;
  if (context === "interaction" && item.kind === "feedback" && item.interaction)
    return item.interaction.counterpartRef;
  return item.ref;
}

function exact(items: Located[], refs: readonly string[], context: ReadFilter["context"]) {
  const groups = Map.groupBy(items, (item) => groupKey(item, context));
  const byRef = new Map<string, Located[]>();
  for (const group of groups.values()) for (const member of group) byRef.set(member.ref, group);
  const requested = new Set(refs);
  const seen = new Set<Located[]>();
  const selected: Selected[] = [];
  let matchCount = 0;
  for (const ref of requested) {
    const group = byRef.get(ref);
    if (!group) {
      selected.push({ ref, unavailable: true });
      continue;
    }
    matchCount++;
    if (seen.has(group)) continue;
    seen.add(group);
    for (const member of group) selected.push({ ...member, matched: requested.has(member.ref) });
  }
  return { selected, matchCount };
}

export function expand(items: Located[], direct: Located[], { refs, context }: ReadFilter) {
  if (refs) return exact(items, refs, context);
  const groups = new Set(direct.map((item) => groupKey(item, context)));
  const matched = new Set(direct);
  const selected: Selected[] = items
    .filter((item) => groups.has(groupKey(item, context)))
    .map((item) => ({ ...item, matched: matched.has(item) }));
  return { selected, matchCount: direct.length };
}

function provenance(record: RedactedRecord) {
  const categories = new Set(record.redactions?.map(({ category }) => category));
  return {
    ...(categories.size > 0 && { redactionCategories: [...categories] }),
    ...(record.timestamp && { timestamp: record.timestamp }),
    ...(record.kind === "agent" && { phase: record.phase }),
    ...(record.truncated && record.originalBytes !== undefined
      ? { truncated: record.truncated, originalBytes: record.originalBytes }
      : {}),
  };
}

export function describe(
  { interaction, ...identity }: Located & { matched: boolean },
  record: RedactedRecord,
  filter: ReadFilter,
) {
  const view = filter.view ?? (filter.refs ? "full" : "overview");
  const presentation = presentContent(record, view, identity.matched ? filter.contentOffset : 0);
  if (!presentation) return undefined;
  return {
    ...identity,
    ...interaction,
    ...provenance(record),
    ...(identity.matched && filter.search && searchRecord(filter.search, record, interaction)),
    ...presentation,
  };
}
