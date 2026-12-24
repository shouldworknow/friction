import { requireRead, type ReadAuthorization } from "@friction/access";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { headers, load } from "../persistence/records.ts";
import { searchRecord } from "../core/record-search.ts";
import type { RedactedRecord } from "../core/source.ts";
import {
  validateFilter,
  type RecordPage,
  type Selected,
  indexRecords,
  matches,
  describe,
  expand,
  type ReadFilter,
  type Located,
} from "../core/records.ts";

// Search retained content in batches. Keep only matching locations between
// batches, then generate excerpts for the returned page in the same snapshot.
const directMatches = Effect.fn(function* (
  workspaceId: string,
  items: Located[],
  filter: ReadFilter,
) {
  if (filter.refs) return [];
  const candidates = items.filter((item) => matches(item, filter));
  if (!filter.search) return candidates;
  const matched: Located[] = [];
  const batchSize = 12;
  for (let index = 0; index < candidates.length; index += batchSize) {
    const batch = candidates.slice(index, index + batchSize);
    const records = yield* load(workspaceId, batch);
    for (const item of batch) {
      const record = records.get(item.ref);
      if (!record) return yield* Effect.fail("Could not read the selected Record.");
      if (searchRecord(filter.search, record, item.interaction)) matched.push(item);
    }
  }
  return matched;
});

function display(item: Selected, contents: Map<string, RedactedRecord>, filter: ReadFilter) {
  if ("unavailable" in item) return item;
  const record = contents.get(item.ref);
  if (!record) return "Could not read the selected Record.";
  return (
    describe(item, record, filter) ??
    "Use a contentOffset within the retained content at a Unicode character boundary."
  );
}

function pageSelection(selected: Selected[], filter: ReadFilter) {
  const offset = filter.offset ?? 0;
  const page = selected.slice(offset, offset + 20);
  const items = page.filter((item) => "sourceId" in item);
  // A continuation must be valid even when paging skips the requested
  // Record or returns only earlier context. Missing refs stay unavailable.
  const target =
    filter.contentOffset === undefined
      ? undefined
      : selected.find((item) => item.ref === filter.refs?.[0]);
  if (target && "sourceId" in target && !items.includes(target)) items.push(target);
  return { page, items, target };
}

const render = Effect.fn(function* (workspaceId: string, selected: Selected[], filter: ReadFilter) {
  const { page, items, target } = pageSelection(selected, filter);
  const contents = yield* load(workspaceId, items);
  const continuation = target && display(target, contents, filter);
  if (typeof continuation === "string") return yield* Effect.fail(continuation);
  const records: (typeof RecordPage.Type.records)[number][] = [];
  let bytes = 0;
  for (const item of page) {
    const entry = item === target && continuation ? continuation : display(item, contents, filter);
    if (typeof entry === "string") return yield* Effect.fail(entry);
    bytes += Buffer.byteLength(JSON.stringify(entry));
    // Always advance, even if an unusually long tool name fills the page.
    if (records.length && bytes > 16_000) break;
    records.push(entry);
  }
  return records;
});

const read = Effect.fn(function* (
  workspaceId: string,
  filter: ReadFilter,
  ids?: readonly string[],
) {
  const client = yield* SqlClient.SqlClient;
  yield* client`set transaction isolation level repeatable read, read only`;
  const rows = yield* headers(workspaceId, ids);
  const available = indexRecords(rows, filter.sourceIds);
  if (!available)
    return yield* Effect.fail(
      "One or more Sources are unavailable. Use list_sources to check the selected Workspace.",
    );
  const direct = yield* directMatches(workspaceId, available, filter);
  const { selected, matchCount } = expand(available, direct, filter);
  const offset = filter.offset ?? 0;
  const records = yield* render(workspaceId, selected, filter);
  const next = offset + records.length;
  return {
    records,
    total: selected.length,
    matchCount,
    nextOffset: next < selected.length ? next : null,
  };
});

export const readRecords = Effect.fn(function* (
  permission: ReadAuthorization<"sources.read">,
  filter: ReadFilter,
) {
  const workspaceId = yield* requireRead(permission, "sources.read");
  const citations = validateFilter(filter);
  if (typeof citations === "string") return yield* Effect.fail(citations);
  const ids = citations?.map(({ id }) => id) ?? filter.sourceIds;
  const client = yield* SqlClient.SqlClient;
  return yield* client
    .withTransaction(read(workspaceId, filter, ids))
    .pipe(
      Effect.mapError((error) =>
        typeof error === "string"
          ? error
          : "Could not read Records. Check the local Friction server and retry.",
      ),
    );
});
