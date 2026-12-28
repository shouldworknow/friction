import {
  inWorkspace,
  readingWorkspace,
  requireDeveloper,
  type DeveloperAuthorization,
  requireRead,
  type ReadAuthorization,
} from "@friction/access";
import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { lockSelection } from "@friction/workspaces/locks";
import type { WorkspaceSelection } from "@friction/workspaces";
import { Effect } from "effect";
import type { Listing } from "../core/list-request.ts";
import { SourcesTooLarge, SourcesUnavailable, StaleRemoval } from "../core/errors.ts";
import type { SourceId } from "../core/source.ts";
import {
  discover,
  existing,
  type Ends,
  loadCatalog,
  loadOverviews,
  recordedServers,
  volumes,
} from "../persistence/catalog.ts";
import { savedRecords, timelineRecords } from "../persistence/records.ts";
import { countRecords, deleteSource } from "../persistence/history.ts";
import { endAbsence } from "./absence.ts";
import { moments, readableContent, titleFrom } from "./moments.ts";

export const discoverSources = Effect.fn(function* (
  permission: ReadAuthorization<"sources.list">,
  listing: Listing,
) {
  const workspaceId = yield* requireRead(permission, "sources.list");
  return yield* readingWorkspace(
    workspaceId,
    Effect.gen(function* () {
      const page = yield* discover(workspaceId, listing);
      return { ...page, ...(yield* knownServers(workspaceId, listing, page.total)) };
    }),
  );
});

// A filter that finds nothing reads as "no Source used it". Show a likely misspelling for what it is.
const knownServers = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  { server }: Listing,
  total: number,
) {
  if (server === undefined || total > 0) return {};
  const servers = (yield* recordedServers(workspaceId)).map((row) => row.server);
  return servers.includes(server) ? {} : { knownServers: servers };
});

export const sourceCatalog = Effect.fn(function* (
  permission: DeveloperAuthorization<"sources.list">,
  id?: SourceId,
) {
  const workspaceId = yield* requireDeveloper(permission, "sources.list");
  const sources = yield* readingWorkspace(workspaceId, loadCatalog(workspaceId, id));
  return sources.map(measured);
});

/** A Source with its size as a number: the text of its Records, counted in characters. */
function measured<Source extends { characters: string }>(source: Source) {
  return { ...source, characters: Number(source.characters) };
}

type Overview = Effect.Success<ReturnType<typeof loadOverviews>>[number];

function summary(overview: Overview) {
  const { id, type, recordCount, startedAt, servers, calls, failedCalls, firstRequest } = overview;
  const title = firstRequest === null ? null : titleFrom(firstRequest);
  return { id, title, agent: type, records: recordCount, servers, calls, failedCalls, startedAt };
}

/**
 * Sources as a person recognizes them, the session that started last first. Every Source of the
 * Workspace, unless some are named.
 */
export const sourceSummaries = Effect.fn(function* (
  permission: DeveloperAuthorization<"sources.list">,
  ids?: readonly SourceId[],
) {
  const workspaceId = yield* requireDeveloper(permission, "sources.list");
  if (ids?.length === 0) return [];
  const overviews = yield* readingWorkspace(workspaceId, loadOverviews(workspaceId, ids));
  return overviews.map(summary);
});

/** Which of these Sources the Workspace doesn't have, or has no more, in the order given. */
export const missingSources = Effect.fn(function* (
  permission: DeveloperAuthorization<"sources.list">,
  ids: readonly SourceId[],
) {
  const workspaceId = yield* requireDeveloper(permission, "sources.list");
  if (ids.length === 0) return [];
  const found = yield* readingWorkspace(workspaceId, existing(workspaceId, ids));
  const present = new Set(found.map(({ id }) => id));
  return ids.filter((id) => !present.has(id));
});

/** A Source and what happened in its session, or nothing when the Workspace doesn't have it. */
export const sourceTimeline = Effect.fn(function* (
  permission: DeveloperAuthorization<"sources.read">,
  id: SourceId,
) {
  const workspaceId = yield* requireDeveloper(permission, "sources.read");
  return yield* readingWorkspace(
    workspaceId,
    Effect.gen(function* () {
      const [overview] = yield* loadOverviews(workspaceId, [id]);
      if (!overview) return undefined;
      return {
        ...summary(overview),
        moments: moments(yield* timelineRecords(workspaceId, id)),
      };
    }),
  );
});

/** The Records at these positions in full, in order. Leaves out any that the Source doesn't have. */
export const readRecordsAt = Effect.fn(function* (
  permission: DeveloperAuthorization<"sources.read">,
  id: SourceId,
  positions: readonly number[],
) {
  const workspaceId = yield* requireDeveloper(permission, "sources.read");
  if (positions.length === 0) return [];
  const saved = yield* readingWorkspace(workspaceId, savedRecords(workspaceId, id, positions));
  return saved.map(({ position, record }) => readableContent(position, record));
});

// Positions are immutable. Bound a read by the last position seen when the
// developer opened the Source so a concurrent append cannot extend the review.
export const readSourcePage = Effect.fn(function* (
  permission: DeveloperAuthorization<"sources.read">,
  id: SourceId,
  position: number,
  through: number,
) {
  const workspaceId = yield* requireDeveloper(permission, "sources.read");
  const range = { from: position, to: through, limit: 10 };
  return yield* readingWorkspace(workspaceId, savedRecords(workspaceId, id, range));
});

/**
 * What the named Sources hold, or every Source of the Workspace when none is named. A Source is
 * read up to its position in `ends`, or in full without one. Refuses more than `maxCharacters` of
 * Records, so a caller never loads what it can't use.
 */
export const readSources = Effect.fn(function* (
  permission: DeveloperAuthorization<"sources.read">,
  ids: readonly SourceId[] | undefined,
  { maxCharacters, ends = new Map() }: { maxCharacters: number; ends?: Ends | undefined },
) {
  const workspaceId = yield* requireDeveloper(permission, "sources.read");
  const wanted = ids && [...new Set(ids)];
  if (wanted?.length === 0) return [];
  return yield* readingWorkspace(
    workspaceId,
    Effect.gen(function* () {
      const chosen = (yield* volumes(workspaceId, wanted, ends)).map(measured);
      if (wanted && chosen.length !== wanted.length)
        return yield* Effect.fail(new SourcesUnavailable());
      const total = chosen.reduce((sum, source) => sum + source.characters, 0);
      if (total > maxCharacters)
        return yield* Effect.fail(
          new SourcesTooLarge({
            sources: chosen.map(({ id, characters }) => ({ id, characters })),
          }),
        );

      return yield* Effect.forEach(chosen, ({ id }) =>
        Effect.map(
          savedRecords(workspaceId, id, { from: 1, to: ends.get(id) ?? Number.MAX_SAFE_INTEGER }),
          (records) => ({ id, records }),
        ),
      );
    }),
  );
});

/**
 * Removes a Source as someone reviewed it, unless it has grown since. Investigations may hold
 * Findings that cite it, so for a person who removes one, use `removeSourceAndInvestigations`.
 */
export const removeSource = Effect.fn(function* (
  permission: DeveloperAuthorization<"sources.remove">,
  id: SourceId,
  expected: { selection: WorkspaceSelection; recordCount: number },
) {
  const workspaceId = yield* requireDeveloper(permission, "sources.remove");
  return yield* inWorkspace(
    workspaceId,
    Effect.gen(function* () {
      if (!(yield* lockSelection(workspaceId, expected.selection)))
        return yield* Effect.fail(new StaleRemoval());
      // A reimport gets a new ID. Only an append can change this Source in place.
      const recordCount = yield* countRecords(workspaceId, id);
      if (recordCount !== undefined && recordCount !== expected.recordCount)
        return yield* Effect.fail(new StaleRemoval());
      const removed = yield* deleteSource(workspaceId, id);
      if (!removed) return false;
      endAbsence(removed.workspaceId, removed);
      return true;
    }),
  );
});
