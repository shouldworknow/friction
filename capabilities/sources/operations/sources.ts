import {
  inWorkspace,
  readingWorkspace,
  requireDeveloper,
  type DeveloperAuthorization,
  requireRead,
  type ReadAuthorization,
} from "@friction/access";
import { lockSelection } from "@friction/workspaces/locks";
import type { WorkspaceSelection } from "@friction/workspaces";
import { Effect } from "effect";
import { type ListFilter, parseListing } from "../core/list-request.ts";
import { InvalidFilter, StaleRemoval } from "../core/errors.ts";
import type { SourceId } from "../core/source.ts";
import { query } from "../persistence/query.ts";
import { discover, loadCatalog, summaries } from "../persistence/catalog.ts";
import { decodeRecord, recordsIn } from "../persistence/records.ts";
import { deleteSource } from "../persistence/history.ts";
import { endAbsence } from "./absence.ts";

export const discoverSources = Effect.fn(function* (
  permission: ReadAuthorization<"sources.list">,
  filter: ListFilter,
) {
  const workspaceId = yield* requireRead(permission, "sources.list");
  const listing = yield* Effect.fromResult(parseListing(filter)).pipe(
    Effect.mapError((advice) => new InvalidFilter({ advice })),
  );
  return yield* readingWorkspace(workspaceId, discover(workspaceId, listing));
});

export const sourceCatalog = Effect.fn(function* (
  permission: DeveloperAuthorization<"sources.list">,
  id?: SourceId,
) {
  const workspaceId = yield* requireDeveloper(permission, "sources.list");
  return yield* readingWorkspace(workspaceId, loadCatalog(workspaceId, id));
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
  const rows = yield* readingWorkspace(
    workspaceId,
    query(
      recordsIn(workspaceId, id)
        .where("source_records.position", ">=", String(position))
        .where("source_records.position", "<=", String(through))
        .orderBy("source_records.position")
        .limit(10),
    ),
  );
  return yield* Effect.forEach(rows, decodeRecord);
});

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
      const [current] = yield* query(summaries(workspaceId).where("id", "=", id));
      if (current && current.recordCount !== expected.recordCount)
        return yield* Effect.fail(new StaleRemoval());
      const [removed] = yield* deleteSource(workspaceId, id);
      if (!removed) return false;
      endAbsence(removed.workspaceId, removed);
      return true;
    }),
  );
});
