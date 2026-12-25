import { requireRead, type ReadAuthorization } from "@friction/access";
import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { Effect, Match, Schema } from "effect";
import { SqlClient } from "effect/sql";
import { fillPage } from "../core/page.ts";
import { canContinueAt } from "../core/record-content.ts";
import { present } from "../core/record-page.ts";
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
import { type RedactedRecord, SourceId } from "../core/source.ts";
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

const readPage = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  request: Browsing | Citing,
) {
  const client = yield* SqlClient.SqlClient;
  yield* client`set transaction isolation level repeatable read, read only`;

  const { selected, matchCount } = yield* select(workspaceId, request);

  const { offset } = request;
  const records = yield* presentPage(workspaceId, selected.slice(offset, offset + 20), request);

  const next = offset + records.length;
  return {
    records,
    total: selected.length,
    matchCount,
    nextOffset: next < selected.length ? next : null,
  };
});

const select = (workspaceId: AuthorizedWorkspaceId, request: Browsing | Citing) =>
  Match.value(request).pipe(
    Match.discriminatorsExhaustive("type")({
      browse: (browsing) => browse(workspaceId, browsing),
      cite: (citing) => openCitations(workspaceId, citing),
    }),
  );

const browse = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  { criteria, context }: Browsing,
) {
  const { search } = criteria;
  // Text that could not be a Source ID names no Source.
  const sourceIds = criteria.sourceIds?.filter(Schema.is(SourceId));
  if (sourceIds?.length !== criteria.sourceIds?.length)
    return yield* Effect.fail(unavailableSources);
  const available = indexRecords(yield* browsedHeaders(workspaceId, sourceIds), sourceIds);
  if (!available) return yield* Effect.fail(unavailableSources);

  const candidates = available.filter((item) => matches(item, criteria));
  const matching = search ? yield* searchContent(workspaceId, candidates, search) : candidates;
  return withContext(available, matching, context);
});

const openCitations = Effect.fn(function* (workspaceId: AuthorizedWorkspaceId, request: Citing) {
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
  workspaceId: AuthorizedWorkspaceId,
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
  workspaceId: AuthorizedWorkspaceId,
  { selected }: Selection,
  contentOffset: number,
) {
  const cited = selected.filter((entry) => entry.type === "found").find(({ matched }) => matched);
  if (!cited) return;

  const record = yield* contentOf(cited.item, yield* load(workspaceId, [cited.item]));
  if (!canContinueAt(record, contentOffset))
    yield* Effect.fail(
      "Use a contentOffset within the retained content at a Unicode character boundary.",
    );
});

const presentPage = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  entries: Selection["selected"],
  request: Browsing | Citing,
) {
  const found = entries.filter((entry) => entry.type === "found").map(({ item }) => item);
  const contents = yield* load(workspaceId, found);

  const [first, ...rest] = yield* Effect.forEach(entries, (entry) =>
    presentEntry(entry, contents, request),
  );
  return first ? fillPage([first, ...rest], 16_000) : [];
});

const presentEntry = (
  entry: Selection["selected"][number],
  contents: Map<string, RedactedRecord>,
  request: Browsing | Citing,
) =>
  Match.value(entry).pipe(
    Match.discriminatorsExhaustive("type")({
      found: (found) =>
        Effect.map(contentOf(found.item, contents), (record) => present(found, record, request)),
      unavailable: ({ ref }) => Effect.succeed({ ref, unavailable: true as const }),
    }),
  );

function contentOf({ ref }: Located, contents: Map<string, RedactedRecord>) {
  const record = contents.get(ref);
  return record ? Effect.succeed(record) : Effect.fail("Could not read the selected Record.");
}
