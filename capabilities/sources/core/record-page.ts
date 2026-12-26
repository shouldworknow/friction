import * as Schema from "effect/Schema";
import { CallStatus, RecordKind, RedactionCategory, type RedactedRecord } from "./source.ts";
import { presentContent } from "./record-content.ts";
import { searchRecord } from "./record-search.ts";
import type { Browsing, Citing, View } from "./read-request.ts";
import type { Found, Selection } from "./records.ts";

const positive = Schema.Int.check(Schema.isGreaterThan(0));
const offset = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
const text = Schema.Trimmed.check(Schema.isNonEmpty());

// A compact entry leaves out what its ref already says, and matched unless it is false.
const entry = Schema.Struct({
  ref: text,
  sourceId: Schema.optionalKey(text),
  kind: RecordKind,
  turn: positive,
  position: Schema.optionalKey(positive),
  matched: Schema.optionalKey(Schema.Boolean),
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
  knownServers: Schema.optionalKey(Schema.Array(text)),
  knownTools: Schema.optionalKey(Schema.Array(text)),
});

function provenance(record: RedactedRecord) {
  const categories = new Set(record.redactions?.map(({ category }) => category));
  return {
    ...(categories.size > 0 && { redactionCategories: [...categories] }),
    ...(record.kind === "agent" && { phase: record.phase }),
    ...(record.truncated && record.originalBytes !== undefined
      ? { truncated: record.truncated, originalBytes: record.originalBytes }
      : {}),
  };
}

type Selected = Selection["selected"][number];

const refOf = (selected: Selected) =>
  selected.type === "found" ? selected.item.ref : selected.ref;
const counterpartOf = (selected: Selected) =>
  selected.type === "found" ? selected.item.counterpartRef : undefined;

/** The Records of calls whose two halves sit side by side on the page, where each shows the other. */
export function pairedOnPage(entries: readonly Selected[]): ReadonlySet<string> {
  const paired = new Set<string>();
  for (const [index, next] of entries.entries()) {
    const previous = entries[index - 1];
    if (previous && counterpartOf(previous) === refOf(next))
      paired.add(refOf(previous)).add(refOf(next));
  }
  return paired;
}

/** How many entries a page cut to this length keeps, so that no pair loses its other half. */
export function withoutPartedPair(entries: readonly Selected[], length: number) {
  const [last, cut] = [entries[length - 1], entries[length]];
  const parted = last && cut && counterpartOf(last) === refOf(cut);
  return parted && length > 1 ? length - 1 : length;
}

// Halves of different calls can sit side by side, so only a pair goes without counterpartRef.
function compact({ item, matched }: Found, paired: ReadonlySet<string>) {
  const { sourceId: _, position: __, counterpartRef, ...rest } = item;
  return {
    ...rest,
    ...(counterpartRef && !paired.has(item.ref) && { counterpartRef }),
    ...(!matched && { matched }),
  };
}

function header(found: Found, record: RedactedRecord, view: View, paired: ReadonlySet<string>) {
  if (view === "compact") return compact(found, paired);
  const { item, matched } = found;
  return { ...item, matched, ...(record.timestamp && { timestamp: record.timestamp }) };
}

export function present(
  found: Found,
  record: RedactedRecord,
  request: Browsing | Citing,
  paired: ReadonlySet<string>,
) {
  const { item, matched } = found;
  const search = matched && request.type === "browse" ? request.criteria.search : undefined;
  const contentOffset = matched && request.type === "cite" ? request.contentOffset : 0;

  return {
    ...header(found, record, request.view, paired),
    ...provenance(record),
    ...(search && searchRecord(search, record, item)),
    ...presentContent(record, request.view, contentOffset),
  };
}
