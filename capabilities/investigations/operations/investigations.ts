import {
  inWorkspace,
  readingWorkspace,
  requireDeveloper,
  type DeveloperAuthorization,
} from "@friction/access";
import type { SourceId } from "@friction/sources/core";
import { Effect, Schema } from "effect";
import { InvestigationUnderWay } from "../core/errors.ts";
import { type CitingFindings, InvestigationId } from "../core/investigation.ts";
import {
  comparisonsFrom,
  findingsCiting,
  removeInvestigation,
} from "../persistence/investigations.ts";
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

/** The Comparisons that check a Finding of this Investigation, the one that started first first. */
export const listComparisons = Effect.fn(function* (
  permission: DeveloperAuthorization<"investigations.read">,
  id: InvestigationId,
) {
  const workspaceId = yield* requireDeveloper(permission, "investigations.read");
  const isUnderWay = yield* noteUnderWay;
  return yield* readingWorkspace(
    workspaceId,
    Effect.gen(function* () {
      const found = yield* Effect.forEach(yield* comparisonsFrom(id), (comparison) =>
        load(workspaceId, isUnderWay, comparison.id),
      );
      return found.filter((comparison) => comparison !== undefined);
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

const isTitled = Schema.is(Schema.Struct({ title: Schema.String }));
// A Finding in a form that this version doesn't know must not keep anyone from removing a Source.
const titleOf = (finding: unknown) =>
  isTitled(finding) ? finding.title : "A Finding that this version of Friction can't read";

/**
 * The Findings that cite a Source, by Investigation, the one that started last first. Each comes
 * with how many Findings the Investigation holds.
 */
export const listFindingsCiting = Effect.fn(function* (
  permission: DeveloperAuthorization<"investigations.read">,
  source: SourceId,
) {
  const workspaceId = yield* requireDeveloper(permission, "investigations.read");
  const rows = yield* readingWorkspace(workspaceId, findingsCiting(workspaceId, source));
  const byInvestigation = Map.groupBy(rows, ({ investigation }) => investigation);
  return [...byInvestigation].map(([id, citing]): CitingFindings => ({
    id: InvestigationId.make(id),
    findings: citing[0]?.together ?? 0,
    citing: citing.map(({ finding }) => titleOf(finding)),
  }));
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
