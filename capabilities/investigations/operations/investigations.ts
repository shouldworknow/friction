import {
  inWorkspace,
  readingWorkspace,
  requireWorkspaceDeveloper,
  type WorkspaceDeveloper,
} from "@friction/access";
import { Effect } from "effect";
import { InvestigationUnderWay } from "../core/errors.ts";
import { type InvestigationId, progressOf } from "../core/investigation.ts";
import {
  comparisonsFrom,
  findInvestigation,
  removeInvestigation,
} from "../persistence/investigations.ts";
import { load, loadSummaries } from "./load.ts";
import { cancel, noteUnderWay } from "./under-way.ts";

/** Every Investigation of the Workspace, the one that started last first. */
export const listInvestigations = Effect.fn(function* (developer: WorkspaceDeveloper) {
  const workspaceId = yield* requireWorkspaceDeveloper(developer, "investigations.list");
  return yield* readingWorkspace(workspaceId, loadSummaries(workspaceId, yield* noteUnderWay));
});

/** An Investigation with its Findings, or nothing when the Workspace doesn't have it. */
export const readInvestigation = Effect.fn(function* (
  developer: WorkspaceDeveloper,
  id: InvestigationId,
) {
  const workspaceId = yield* requireWorkspaceDeveloper(developer, "investigations.read");
  return yield* readingWorkspace(workspaceId, load(workspaceId, yield* noteUnderWay, id));
});

/**
 * An Investigation as `readInvestigation` answers with it, and the Comparisons that check one of its
 * Findings, the one that started first first.
 */
export const readInvestigationAndChecks = Effect.fn(function* (
  developer: WorkspaceDeveloper,
  id: InvestigationId,
) {
  const workspaceId = yield* requireWorkspaceDeveloper(developer, "investigations.read");
  const isUnderWay = yield* noteUnderWay;
  return yield* readingWorkspace(
    workspaceId,
    Effect.gen(function* () {
      const investigation = yield* load(workspaceId, isUnderWay, id);
      if (!investigation) return undefined;
      const checks = yield* Effect.forEach(yield* comparisonsFrom(id), (comparison) =>
        load(workspaceId, isUnderWay, comparison.id),
      );
      return { investigation, checks: checks.filter((check) => check?.kind === "comparison") };
    }),
  );
});

/** Stops an Investigation that's under way, and keeps it as cancelled. */
export const stopInvestigation = Effect.fn(function* (
  developer: WorkspaceDeveloper,
  id: InvestigationId,
) {
  yield* cancel(yield* requireWorkspaceDeveloper(developer, "investigations.stop"), id);
});

/** Deletes an Investigation with its Findings. Answers whether the Workspace had it. */
export const deleteInvestigation = Effect.fn(function* (
  developer: WorkspaceDeveloper,
  id: InvestigationId,
) {
  const workspaceId = yield* requireWorkspaceDeveloper(developer, "investigations.delete");
  const isUnderWay = yield* noteUnderWay;
  return yield* inWorkspace(
    workspaceId,
    Effect.gen(function* () {
      const found = yield* findInvestigation(workspaceId, id);
      if (found && progressOf(found.outcome, isUnderWay(id)) === "underWay")
        return yield* Effect.fail(new InvestigationUnderWay());
      return (yield* removeInvestigation(workspaceId, id)).length === 1;
    }),
  );
});
