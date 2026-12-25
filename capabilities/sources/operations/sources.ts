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
import { discover, loadCatalog } from "../persistence/catalog.ts";
import { savedRecords } from "../persistence/records.ts";
import { countRecords, deleteSource } from "../persistence/history.ts";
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
  const range = { from: position, to: through, limit: 10 };
  return yield* readingWorkspace(workspaceId, savedRecords(workspaceId, id, range));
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
