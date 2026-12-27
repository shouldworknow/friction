import { type DeveloperAuthorization, readingWorkspace, requireDeveloper } from "@friction/access";
import { type AuthorizedWorkspaceId, PermissionRefused } from "@friction/access/core";
import { logUnexpected } from "@friction/diagnostics";
import { removeSource, sourceCatalog } from "@friction/sources";
import type { SourceId } from "@friction/sources/core";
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

/** Permissions for different Workspaces would relate a Source to Investigations that can't cite it. */
const forOneWorkspace = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  ...others: AuthorizedWorkspaceId[]
) {
  if (others.some((other) => other !== workspaceId))
    return yield* Effect.fail(new PermissionRefused());
  return workspaceId;
});

/**
 * What removing a Source would mean for Investigations: those with Findings that nobody could check
 * any more, and whether one is under way, whose Findings could come to cite the Source too.
 */
export const reviewSourceRemoval = Effect.fn(function* (
  permissions: {
    readonly list: DeveloperAuthorization<"investigations.list">;
    readonly read: DeveloperAuthorization<"investigations.read">;
  },
  source: SourceId,
) {
  const workspaceId = yield* forOneWorkspace(
    yield* requireDeveloper(permissions.list, "investigations.list"),
    yield* requireDeveloper(permissions.read, "investigations.read"),
  );
  // Read before the Findings, so that an Investigation that ends in between isn't missed.
  const all = yield* listInvestigations(permissions.list);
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
  permissions: {
    readonly remove: DeveloperAuthorization<"sources.remove">;
    readonly delete: DeveloperAuthorization<"investigations.delete">;
    readonly read: DeveloperAuthorization<"investigations.read">;
  },
  source: SourceId,
  {
    investigations,
    ...expected
  }: Expected & { readonly investigations: readonly InvestigationId[] },
) {
  const workspaceId = yield* forOneWorkspace(
    yield* requireDeveloper(permissions.remove, "sources.remove"),
    yield* requireDeveloper(permissions.delete, "investigations.delete"),
    yield* requireDeveloper(permissions.read, "investigations.read"),
  );
  if (!(yield* removeSource(permissions.remove, source, expected))) return undefined;
  // The Source is gone, so one that can't be deleted must not hide what became of the others.
  const deletions = yield* Effect.forEach(investigations, (id) =>
    deleteInvestigation(permissions.delete, id).pipe(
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
  permission: DeveloperAuthorization<"sources.list">,
  { sources }: Pick<Investigation, "sources">,
) {
  const present = new Set((yield* sourceCatalog(permission)).map(({ id }) => id));
  return sources.map(({ id }) => id).filter((id) => !present.has(id));
});
