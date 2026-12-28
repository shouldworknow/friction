import { type DeveloperAuthorization, readingWorkspace, requireDeveloper } from "@friction/access";
import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { compareSessions, sessionsToAnalyze } from "@friction/analysis";
import { NothingToAnalyze, type SessionFinding } from "@friction/analysis/core";
import { sourceSummaries } from "@friction/sources";
import { parseRecordRef, type SourceId } from "@friction/sources/core";
import { Effect } from "effect";
import { BaselineRemoved, FindingMissing, SourcesTooEarly } from "../core/errors.ts";
import type { FindingRef } from "../core/investigation.ts";
import { startedNoLaterThan } from "../core/started.ts";
import { authorizedWorkspace, type Permissions } from "./investigate.ts";
import { load } from "./load.ts";
import { oneWorkspace } from "./one-workspace.ts";
import { nextId, type Prepared, start } from "./run.ts";
import { listRemovedSources } from "./source-removal.ts";
import { noteUnderWay } from "./under-way.ts";

type Request = Omit<Parameters<typeof compareSessions>[1], "finding"> & {
  readonly finding: FindingRef;
  /** Sources from after the Change. Those of the Baseline are left out. */
  readonly after: readonly SourceId[];
};

const checkedFinding = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  { investigation: id, number }: FindingRef,
) {
  const investigation = yield* readingWorkspace(
    workspaceId,
    load(workspaceId, yield* noteUnderWay, id),
  );
  const finding =
    investigation?.kind === "question" ? investigation.findings[number - 1] : undefined;
  if (!investigation || !finding) return yield* Effect.fail(new FindingMissing());
  return { examined: investigation.sources, finding };
});

/** Whether any of these Sources started too early to show what a Change did to the Finding. */
const someTooEarly = Effect.fn(function* (
  permission: DeveloperAuthorization<"sources.list">,
  { whatHappened }: SessionFinding,
  { baseline, later }: { baseline: readonly SourceId[]; later: readonly SourceId[] },
) {
  const cited = new Set(
    whatHappened.flatMap(({ evidence }) => evidence.map((ref) => parseRecordRef(ref)?.id)),
  );
  const showing = yield* sourceSummaries(
    permission,
    baseline.filter((id) => cited.has(id)),
  );
  return (yield* sourceSummaries(permission, later)).some(startedNoLaterThan(showing));
});

const prepare = Effect.fn(function* (
  permissions: Permissions & { readonly list: DeveloperAuthorization<"sources.list"> },
  { finding: ref, after: chosen, change, ...request }: Request,
) {
  const workspaceId = yield* oneWorkspace(
    yield* authorizedWorkspace(permissions),
    yield* requireDeveloper(permissions.list, "sources.list"),
  );
  const { examined, finding } = yield* checkedFinding(workspaceId, ref);
  const removed = yield* listRemovedSources(permissions.list, { sources: examined });
  // A session that went on can hold Records from after the Change. The Baseline ends where the
  // Investigation did.
  const baseline = new Map(
    examined.filter(({ id }) => !removed.includes(id)).map(({ id, records }) => [id, records]),
  );
  if (baseline.size === 0) return yield* Effect.fail(new BaselineRemoved());

  const later = chosen.filter((id) => !baseline.has(id));
  if (later.length === 0) return yield* Effect.fail(new NothingToAnalyze());
  if (yield* someTooEarly(permissions.list, finding, { baseline: [...baseline.keys()], later }))
    return yield* Effect.fail(new SourcesTooEarly());
  const sessions = yield* sessionsToAnalyze(
    permissions.read,
    [...baseline.keys(), ...later],
    baseline,
  );
  const before = sessions.filter(({ id }) => baseline.has(id));
  const after = sessions.filter(({ id }) => !baseline.has(id));
  const examines = (side: typeof before, afterChange: boolean) =>
    side.map(({ id, records }) => ({ id, records: records.length, afterChange }));
  return {
    workspaceId,
    about: {
      kind: "comparison",
      id: nextId(),
      change,
      finding: ref,
      analyst: request.analyst,
      sources: [...examines(before, false), ...examines(after, true)],
      baselineRemoved: removed.length,
    },
    ask: (onPhase) =>
      Effect.map(
        compareSessions({ before, after }, { ...request, change, finding, onPhase }),
        (result) => ({ result }),
      ),
  } satisfies Prepared;
});

/**
 * Has the analyst check what a Change did to a Finding, against every Source that the Finding's
 * Investigation examined. Answers like `startInvestigation`.
 */
export const startComparison = Effect.fn(function* (...given: Parameters<typeof prepare>) {
  return yield* start(yield* prepare(...given));
});
