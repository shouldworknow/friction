import {
  type DeveloperAuthorization,
  readingWorkspace,
  requireDeveloper,
  requireRead,
  type ReadAuthorization,
} from "@friction/access";
import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { Effect, Match, Schema } from "effect";
import { InvalidFilter, SourcesUnavailable, UnreadableRecord } from "../core/errors.ts";
import { fillPage } from "../core/page.ts";
import { canContinueAt } from "../core/record-content.ts";
import { pairedOnPage, present, withoutPartedPair } from "../core/record-page.ts";
import { searchRecord } from "../core/record-search.ts";
import {
  type Browsing,
  type Citing,
  type Criteria,
  parseRequest,
  type ReadFilter,
} from "../core/read-request.ts";
import {
  inCitedOrder,
  indexRecords,
  knownNames,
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
  const request = yield* Effect.fromResult(parseRequest(filter)).pipe(
    Effect.mapError((advice) => new InvalidFilter({ advice })),
  );

  return yield* readingWorkspace(
    workspaceId,
    Effect.flatMap(select(workspaceId, request), (selection) =>
      readPage(workspaceId, request, selection),
    ),
  );
});

/** A developer's search of a Workspace. Without ranges or citations, no filter is invalid. */
export const findRecords = Effect.fn(function* (
  permission: DeveloperAuthorization<"sources.read">,
  criteria: Omit<Criteria, "turns" | "positions">,
  offset: number,
) {
  const workspaceId = yield* requireDeveloper(permission, "sources.read");
  const request = { type: "browse", criteria, context: "none", view: "overview", offset } as const;

  return yield* readingWorkspace(
    workspaceId,
    Effect.flatMap(browse(workspaceId, request), (selection) =>
      readPage(workspaceId, request, selection),
    ),
  );
});

const readPage = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  request: Browsing | Citing,
  { selected, matchCount, ...known }: Selection,
) {
  const { offset, view } = request;
  const longest = view === "compact" ? 100 : 20;
  const records = yield* presentPage(
    workspaceId,
    selected.slice(offset, offset + longest),
    request,
  );

  const next = offset + records.length;
  return {
    records,
    total: selected.length,
    matchCount,
    nextOffset: next < selected.length ? next : null,
    ...known,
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
    return yield* Effect.fail(new SourcesUnavailable());
  const headers = yield* browsedHeaders(workspaceId, sourceIds);
  const available = yield* Effect.fromResult(indexRecords(headers, sourceIds));

  const candidates = available.filter((item) => matches(item, criteria));
  const matching = search ? yield* searchContent(workspaceId, candidates, search) : candidates;
  return { ...withContext(available, matching, context), ...knownNames(available, criteria) };
});

const openCitations = Effect.fn(function* (workspaceId: AuthorizedWorkspaceId, request: Citing) {
  const { citations, context, contentOffset } = request;
  const headers = yield* citedHeaders(workspaceId, citations, context);
  const available = yield* Effect.fromResult(indexRecords(headers));

  const selection = inCitedOrder(available, citations, context);
  if (contentOffset) yield* checkContentOffset(workspaceId, selection, contentOffset);
  return selection;
});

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
      if (searchRecord(search, record, item)) matching.push(item);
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
      new InvalidFilter({
        advice: "Use a contentOffset within the retained content at a Unicode character boundary.",
      }),
    );
});

const presentPage = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  entries: Selection["selected"],
  request: Browsing | Citing,
) {
  // A Record can hold megabytes. Loading a batch at a time lets a page of short ones be long.
  const batchSize = 20;
  const paired = pairedOnPage(entries);
  const page = [];
  for (let start = 0; start < entries.length; start += batchSize) {
    const batch = entries.slice(start, start + batchSize);
    const found = batch.filter((entry) => entry.type === "found").map(({ item }) => item);
    const contents = yield* load(workspaceId, found);
    page.push(
      ...(yield* Effect.forEach(batch, (entry) => presentEntry(entry, contents, request, paired))),
    );

    const [first, ...rest] = page;
    const fitting = first ? fillPage([first, ...rest], 16_000) : [];
    if (fitting.length < page.length) return fitting.slice(0, cutLength(entries, fitting, request));
  }
  return page;
});

// Only a compact page leaves a pair without counterpartRef, so only it must keep pairs whole.
const cutLength = (
  entries: Selection["selected"],
  fitting: readonly unknown[],
  { view }: Browsing | Citing,
) => (view === "compact" ? withoutPartedPair(entries, fitting.length) : fitting.length);

const presentEntry = (
  entry: Selection["selected"][number],
  contents: Map<string, RedactedRecord>,
  request: Browsing | Citing,
  paired: ReadonlySet<string>,
) =>
  Match.value(entry).pipe(
    Match.discriminatorsExhaustive("type")({
      found: (found) =>
        Effect.map(contentOf(found.item, contents), (record) =>
          present(found, record, request, paired),
        ),
      unavailable: ({ ref }) => Effect.succeed({ ref, unavailable: true as const }),
    }),
  );

function contentOf({ ref }: Located, contents: Map<string, RedactedRecord>) {
  const record = contents.get(ref);
  return record ? Effect.succeed(record) : Effect.fail(new UnreadableRecord());
}
