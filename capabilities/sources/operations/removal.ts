import { inWorkspace, requireWorkspaceDeveloper, type WorkspaceDeveloper } from "@friction/access";
import { lockSelection } from "@friction/workspaces/locks";
import type { WorkspaceSelection } from "@friction/workspaces";
import { Effect } from "effect";
import { StaleRemoval } from "../core/errors.ts";
import type { SourceId } from "../core/source.ts";
import { countRecords, deleteSource } from "../persistence/history.ts";
import { endAbsence } from "./absence.ts";

/**
 * Removes a Source as someone reviewed it, unless it has grown since. Findings may cite it, and lint
 * can't see a wrapper, so don't offer this through another operation of Sources.
 */
export const removeSource = Effect.fn(function* (
  developer: WorkspaceDeveloper,
  id: SourceId,
  expected: { selection: WorkspaceSelection; recordCount: number },
) {
  const workspaceId = yield* requireWorkspaceDeveloper(developer, "sources.remove");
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
