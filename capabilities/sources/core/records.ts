import * as Schema from "effect/Schema";
import { RedactionCategory, SourceId, type RedactedRecord } from "./source.ts";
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
  status: Schema.optionalKey(text),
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

export function referenceSource(ref: string) {
  return ref.slice(0, ref.indexOf("."));
}

function validRef(ref: string) {
  const source = referenceSource(ref);
  return Schema.is(SourceId)(source) && /^\.R[1-9]\d*$/.test(ref.slice(source.length));
}

export function invalidFilter(filter: ReadFilter) {
  const { refs, contentOffset, view, turns, positions } = filter;
  if (refs?.some((ref) => !validRef(ref)))
    return "Use the enclosing Record ref from read_records, including the Source ID and .R position.";
  if (refs && Object.keys(selectors).some((key) => Object.hasOwn(filter, key)))
    return "Use refs separately from sourceIds and search filters.";
  if (contentOffset !== undefined && (refs?.length !== 1 || view === "overview"))
    return "Use contentOffset with a single ref in full view.";
  if ([turns, positions].some((bounds) => bounds && bounds.from > bounds.to))
    return "The start of each turn or position range must be at or before its end.";
  return undefined;
}

type Identity = { sourceId: string; position: number; turn: number; kind: RedactedRecord["kind"] };
type Header = Identity & {
  server: string | null;
  tool: string | null;
  status: "failed" | "completed" | null;
  actionPosition: number | null;
};
type Interaction = {
  server: string;
  tool: string;
  status: "failed" | "completed";
  counterpartRef: string;
};
export type Located = Identity & { ref: string; interaction?: Interaction };

// Imported positions are consecutive within each Source. The Feedback's stored
// position link, rather than proximity, identifies its Action.
function locate(rows: Header[]) {
  const located: Located[] = [];
  for (const { sourceId, position, kind, turn, actionPosition, status } of rows) {
    const item: Located = { sourceId, position, kind, turn, ref: sourceId + ".R" + position };
    if (actionPosition && status) {
      const action = located[actionPosition - 1];
      const original = rows[actionPosition - 1];
      if (!action || !original?.server || !original.tool) return undefined;
      const pair = { server: original.server, tool: original.tool, status };
      action.interaction = { ...pair, counterpartRef: item.ref };
      item.interaction = { ...pair, counterpartRef: action.ref };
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
  if (filter.server && item.interaction?.server !== filter.server) return false;
  if (filter.tool && item.interaction?.tool !== filter.tool) return false;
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
  const byRef = new Map(items.map((item) => [item.ref, item]));
  const requested = new Set(refs);
  const seen = new Set<string>();
  const selected: Selected[] = [];
  let matchCount = 0;
  for (const ref of requested) {
    const item = byRef.get(ref);
    if (!item) {
      selected.push({ ref, unavailable: true });
      continue;
    }
    matchCount++;
    const key = groupKey(item, context);
    if (seen.has(key)) continue;
    seen.add(key);
    // The requested item came from this group in the same index.
    for (const member of groups.get(key)!)
      selected.push({ ...member, matched: requested.has(member.ref) });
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
