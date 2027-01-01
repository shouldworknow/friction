import {
  type WorkspaceDeveloper,
  readingWorkspace,
  requireWorkspaceDeveloper,
} from "@friction/access";
import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { logUnexpected } from "@friction/diagnostics";
import { missingSources } from "@friction/sources";
import type { SourceId } from "@friction/sources/core";
import { removeSource } from "@friction/sources/removal";
import { Effect, Schema } from "effect";
import { type CitingFindings, type Investigation, InvestigationId } from "../core/investigation.ts";
import { findingsCiting } from "../persistence/investigations.ts";
import { deleteInvestigation, listInvestigations } from "./investigations.ts";

const isTitled = Schema.is(Schema.Struct({ title: Schema.String }));
// A Finding in a form that this version doesn't know must not keep anyone from removing a Source.
const titleOf = (finding: unknown) =>
  isTitled(finding) ? finding.title : "A Finding that this version of Friction can't read";

/** The Findings that cite a Source, by Investigation, the one that started last first. */
const citing = Effect.fn(function* (workspaceId: AuthorizedWorkspaceId, source: SourceId) {
  const rows = yield* readingWorkspace(workspaceId, findingsCiting(workspaceId, source));
  const byInvestigation = Map.groupBy(rows, ({ investigation }) => investigation);
  return [...byInvestigation].map(([id, found]): CitingFindings => ({
    id: InvestigationId.make(id),
    findings: found[0]?.together ?? 0,
    citing: found.map(({ finding }) => titleOf(finding)),
  }));
});

/**
 * What removing a Source would mean for Investigations: those with Findings that nobody could check
 * any more, and whether one is under way, whose Findings could come to cite the Source too.
 */
export const reviewSourceRemoval = Effect.fn(function* (
  developer: WorkspaceDeveloper,
  source: SourceId,
) {
  const workspaceId = yield* requireWorkspaceDeveloper(developer, "investigations.read");
  // Read before the Findings, so that an Investigation that ends in between isn't missed.
  const all = yield* listInvestigations(developer);
  const isUnderWay = all.some(({ progress }) => progress === "underWay");
  return { investigations: yield* citing(workspaceId, source), isUnderWay };
});

type Expected = Parameters<typeof removeSource>[2];

/**
 * Removes a Source as someone reviewed it, then deletes the Investigations they chose to go with it.
 * Answers with how many it deleted, and which `remaining` ones have Findings that still cite the
 * Source, or null when Friction couldn't check. Answers with nothing when the Workspace doesn't have
 * the Source.
 */
export const removeSourceAndInvestigations = Effect.fn(function* (
  developer: WorkspaceDeveloper,
  source: SourceId,
  {
    investigations,
    ...expected
  }: Expected & { readonly investigations: readonly InvestigationId[] },
) {
  // A refusal must come before the Source is gone, not once the Investigations are due.
  yield* requireWorkspaceDeveloper(developer, "investigations.delete");
  const workspaceId = yield* requireWorkspaceDeveloper(developer, "investigations.read");
  if (!(yield* removeSource(developer, source, expected))) return undefined;
  // The Source is gone, so one that can't be deleted must not hide what became of the others.
  const deletions = yield* Effect.forEach(investigations, (id) =>
    deleteInvestigation(developer, id).pipe(
      logUnexpected("investigations.delete", () => false),
      Effect.orElseSucceed(() => false),
    ),
  );
  const remaining = yield* citing(workspaceId, source).pipe(
    logUnexpected("investigations.read", () => false),
    Effect.orElseSucceed(() => null),
  );
  return { deleted: deletions.filter(Boolean).length, remaining };
});

/** The Sources an Investigation examined that have been removed since. */
export const listRemovedSources = Effect.fn(function* (
  developer: WorkspaceDeveloper,
  { sources }: Pick<Investigation, "sources">,
) {
  return yield* missingSources(
    developer,
    sources.map(({ id }) => id),
  );
});
