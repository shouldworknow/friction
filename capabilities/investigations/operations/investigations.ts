import {
  inWorkspace,
  readingWorkspace,
  requireDeveloper,
  type DeveloperAuthorization,
} from "@friction/access";
import { Effect } from "effect";
import { InvestigationUnderWay } from "../core/errors.ts";
import type { InvestigationId } from "../core/investigation.ts";
import { comparisonsFrom, removeInvestigation } from "../persistence/investigations.ts";
import { load, loadSummaries } from "./load.ts";
import { cancel, noteUnderWay } from "./under-way.ts";

/** Every Investigation of the Workspace, the one that started last first. */
export const listInvestigations = Effect.fn(function* (
  permission: DeveloperAuthorization<"investigations.list">,
) {
  const workspaceId = yield* requireDeveloper(permission, "investigations.list");
  return yield* readingWorkspace(workspaceId, loadSummaries(workspaceId, yield* noteUnderWay));
});

/** An Investigation with its Findings, or nothing when the Workspace doesn't have it. */
export const readInvestigation = Effect.fn(function* (
  permission: DeveloperAuthorization<"investigations.read">,
  id: InvestigationId,
) {
  const workspaceId = yield* requireDeveloper(permission, "investigations.read");
  return yield* readingWorkspace(workspaceId, load(workspaceId, yield* noteUnderWay, id));
});

/**
 * An Investigation as `readInvestigation` answers with it, and the Comparisons that check one of its
 * Findings, the one that started first first.
 */
export const readInvestigationAndChecks = Effect.fn(function* (
  permission: DeveloperAuthorization<"investigations.read">,
  id: InvestigationId,
) {
  const workspaceId = yield* requireDeveloper(permission, "investigations.read");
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
  permission: DeveloperAuthorization<"investigations.stop">,
  id: InvestigationId,
) {
  yield* cancel(yield* requireDeveloper(permission, "investigations.stop"), id);
});

/** Deletes an Investigation with its Findings. Answers whether the Workspace had it. */
export const deleteInvestigation = Effect.fn(function* (
  permission: DeveloperAuthorization<"investigations.delete">,
  id: InvestigationId,
) {
  const workspaceId = yield* requireDeveloper(permission, "investigations.delete");
  const isUnderWay = yield* noteUnderWay;
  return yield* inWorkspace(
    workspaceId,
    Effect.gen(function* () {
      const [found] = yield* loadSummaries(workspaceId, isUnderWay, id);
      if (found?.progress === "underWay") return yield* Effect.fail(new InvestigationUnderWay());
      return (yield* removeInvestigation(workspaceId, id)).length === 1;
    }),
  );
});
