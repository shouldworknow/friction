import { requireRead, type ReadAuthorization } from "@friction/access";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { canContinueAt } from "../core/record-content.ts";
import { type RecordPage, present } from "../core/record-page.ts";
import { searchRecord } from "../core/record-search.ts";
import { type Browsing, type Citing, parseRequest, type ReadFilter } from "../core/read-request.ts";
import {
  inCitedOrder,
  indexRecords,
  type Located,
  matches,
  type Selection,
  withContext,
} from "../core/records.ts";
import type { RedactedRecord } from "../core/source.ts";
import { browsedHeaders, citedHeaders, load } from "../persistence/records.ts";

export const readRecords = Effect.fn(function* (
  permission: ReadAuthorization<"sources.read">,
  filter: ReadFilter,
) {
  const workspaceId = yield* requireRead(permission, "sources.read");
  const request = yield* Effect.fromResult(parseRequest(filter));

  const client = yield* SqlClient.SqlClient;
  return yield* client
    .withTransaction(readPage(workspaceId, request))
    .pipe(
      Effect.mapError((error) =>
        typeof error === "string"
          ? error
          : "Could not read Records. Check the local Friction server and retry.",
      ),
    );
});

const readPage = Effect.fn(function* (workspaceId: string, request: Browsing | Citing) {
  const client = yield* SqlClient.SqlClient;
  yield* client`set transaction isolation level repeatable read, read only`;

  const { selected, matchCount } =
    "citations" in request
      ? yield* openCitations(workspaceId, request)
      : yield* browse(workspaceId, request);
  const records = yield* fillPage(workspaceId, selected.slice(request.offset), request);

  const next = request.offset + records.length;
  return {
    records,
    total: selected.length,
    matchCount,
    nextOffset: next < selected.length ? next : null,
  };
});

const browse = Effect.fn(function* (workspaceId: string, { criteria, context }: Browsing) {
  const { sourceIds, search } = criteria;
  const available = indexRecords(yield* browsedHeaders(workspaceId, sourceIds), sourceIds);
  if (!available) return yield* Effect.fail(unavailableSources);

  const candidates = available.filter((item) => matches(item, criteria));
  const matching = search ? yield* searchContent(workspaceId, candidates, search) : candidates;
  return withContext(available, matching, context);
});

const openCitations = Effect.fn(function* (workspaceId: string, request: Citing) {
  const { citations, context, contentOffset } = request;
  const available = indexRecords(yield* citedHeaders(workspaceId, citations, context));
  if (!available) return yield* Effect.fail(unavailableSources);

  const selection = inCitedOrder(available, citations, context);
  if (contentOffset) yield* checkContentOffset(workspaceId, selection, contentOffset);
  return selection;
});

const unavailableSources =
  "One or more Sources are unavailable. Use list_sources to check the selected Workspace.";

// Batches keep a search from holding all of a large Workspace's content at once.
const searchContent = Effect.fn(function* (
  workspaceId: string,
  candidates: Located[],
  search: string,
) {
  const matching: Located[] = [];
  const batchSize = 12;
  for (let start = 0; start < candidates.length; start += batchSize) {
    const batch = candidates.slice(start, start + batchSize);
    const contents = yield* load(workspaceId, batch);

    for (const item of batch) {
      const record = yield* contentOf(item, contents);
      if (searchRecord(search, record, item.interaction)) matching.push(item);
    }
  }
  return matching;
});

// The page may skip the cited Record, and an invalid contentOffset must still fail.
const checkContentOffset = Effect.fn(function* (
  workspaceId: string,
  { selected }: Selection,
  contentOffset: number,
) {
  const cited = selected.find((item) => "matched" in item && item.matched);
  if (!cited || "unavailable" in cited) return;

  const record = yield* contentOf(cited, yield* load(workspaceId, [cited]));
  if (!canContinueAt(record, contentOffset))
    yield* Effect.fail(
      "Use a contentOffset within the retained content at a Unicode character boundary.",
    );
});

const fillPage = Effect.fn(function* (
  workspaceId: string,
  remaining: Selection["selected"],
  request: Browsing | Citing,
) {
  const items = remaining.slice(0, 20);
  const contents = yield* load(
    workspaceId,
    items.filter((item) => "sourceId" in item),
  );

  const records: (typeof RecordPage.Type.records)[number][] = [];
  let bytes = 0;
  for (const item of items) {
    const record =
      "unavailable" in item ? item : present(item, yield* contentOf(item, contents), request);
    bytes += Buffer.byteLength(JSON.stringify(record));
    // Always advance, even if an unusually long tool name fills the page.
    if (records.length && bytes > 16_000) break;
    records.push(record);
  }
  return records;
});

function contentOf({ ref }: Located, contents: Map<string, RedactedRecord>) {
  const record = contents.get(ref);
  return record ? Effect.succeed(record) : Effect.fail("Could not read the selected Record.");
}
