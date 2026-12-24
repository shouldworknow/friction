import { requireRead, type ReadAuthorization } from "@friction/access";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { headers, load } from "../persistence/records.ts";
import { searchRecord } from "../core/record-search.ts";
import type { RedactedRecord } from "../core/source.ts";
import {
  citationsIn,
  type Citation,
  type RecordPage,
  type Selected,
  indexRecords,
  matches,
  describe,
  expand,
  type ReadFilter,
  type Located,
} from "../core/records.ts";

export const readRecords = Effect.fn(function* (
  permission: ReadAuthorization<"sources.read">,
  filter: ReadFilter,
) {
  const workspaceId = yield* requireRead(permission, "sources.read");
  const citations = yield* Effect.fromResult(citationsIn(filter));

  const client = yield* SqlClient.SqlClient;
  return yield* client
    .withTransaction(readPage(workspaceId, filter, citations))
    .pipe(
      Effect.mapError((error) =>
        typeof error === "string"
          ? error
          : "Could not read Records. Check the local Friction server and retry.",
      ),
    );
});

const readPage = Effect.fn(function* (
  workspaceId: string,
  filter: ReadFilter,
  citations?: readonly Citation[],
) {
  const client = yield* SqlClient.SqlClient;
  yield* client`set transaction isolation level repeatable read, read only`;

  const available = yield* findAvailable(workspaceId, filter, citations);
  const direct = yield* findMatches(workspaceId, available, filter);
  const { selected, matchCount } = expand(available, direct, filter);
  yield* checkContentOffset(workspaceId, selected, filter);

  const offset = filter.offset ?? 0;
  const records = yield* fillPage(workspaceId, selected.slice(offset, offset + 20), filter);

  const next = offset + records.length;
  return {
    records,
    total: selected.length,
    matchCount,
    nextOffset: next < selected.length ? next : null,
  };
});

const findAvailable = Effect.fn(function* (
  workspaceId: string,
  filter: ReadFilter,
  citations?: readonly Citation[],
) {
  const rows = yield* headers(workspaceId, filter, citations);
  const available = indexRecords(rows, filter.sourceIds);
  if (!available)
    return yield* Effect.fail(
      "One or more Sources are unavailable. Use list_sources to check the selected Workspace.",
    );
  return available;
});

const findMatches = Effect.fn(function* (
  workspaceId: string,
  available: Located[],
  filter: ReadFilter,
) {
  if (filter.refs) return [];

  const candidates = available.filter((item) => matches(item, filter));
  if (!filter.search) return candidates;
  return yield* searchContent(workspaceId, candidates, filter.search);
});

// Load content in batches and keep only the locations that match, so a search
// across a large Workspace doesn't hold all of its content at once.
const searchContent = Effect.fn(function* (
  workspaceId: string,
  candidates: Located[],
  search: string,
) {
  const matched: Located[] = [];
  const batchSize = 12;
  for (let start = 0; start < candidates.length; start += batchSize) {
    const batch = candidates.slice(start, start + batchSize);
    const contents = yield* load(workspaceId, batch);

    for (const item of batch) {
      const record = yield* contentOf(item, contents);
      if (searchRecord(search, record, item.interaction)) matched.push(item);
    }
  }
  return matched;
});

// An invalid contentOffset fails even when the page skips the cited Record.
const checkContentOffset = Effect.fn(function* (
  workspaceId: string,
  selected: Selected[],
  filter: ReadFilter,
) {
  if (filter.contentOffset === undefined) return;

  const cited = selected.find((item) => item.ref === filter.refs?.[0]);
  if (!cited || "unavailable" in cited) return;
  yield* present(cited, yield* load(workspaceId, [cited]), filter);
});

const fillPage = Effect.fn(function* (workspaceId: string, items: Selected[], filter: ReadFilter) {
  const available = items.filter((item) => "sourceId" in item);
  const contents = yield* load(workspaceId, available);

  const records: (typeof RecordPage.Type.records)[number][] = [];
  let bytes = 0;
  for (const item of items) {
    const record = "unavailable" in item ? item : yield* present(item, contents, filter);
    bytes += Buffer.byteLength(JSON.stringify(record));
    // Always advance, even if an unusually long tool name fills the page.
    if (records.length && bytes > 16_000) break;
    records.push(record);
  }
  return records;
});

const present = Effect.fn(function* (
  item: Located & { matched: boolean },
  contents: Map<string, RedactedRecord>,
  filter: ReadFilter,
) {
  const presented = describe(item, yield* contentOf(item, contents), filter);
  if (!presented)
    return yield* Effect.fail(
      "Use a contentOffset within the retained content at a Unicode character boundary.",
    );
  return presented;
});

function contentOf({ ref }: Located, contents: Map<string, RedactedRecord>) {
  const record = contents.get(ref);
  return record ? Effect.succeed(record) : Effect.fail("Could not read the selected Record.");
}
