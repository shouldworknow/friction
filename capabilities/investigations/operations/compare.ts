import { type DeveloperAuthorization, readingWorkspace, requireDeveloper } from "@friction/access";
import { type AuthorizedWorkspaceId, PermissionRefused } from "@friction/access/core";
import { compareSessions, sessionsToAnalyze } from "@friction/analysis";
import { NothingToAnalyze } from "@friction/analysis/core";
import { sourceCatalog } from "@friction/sources";
import type { SourceId } from "@friction/sources/core";
import { Effect } from "effect";
import { BaselineRemoved, FindingMissing } from "../core/errors.ts";
import type { FindingRef } from "../core/investigation.ts";
import { authorizedWorkspace, type Permissions } from "./investigate.ts";
import { load } from "./load.ts";
import { nextId, type Prepared, start } from "./run.ts";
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
  const finding = investigation?.findings[number - 1];
  if (!investigation || !finding) return yield* Effect.fail(new FindingMissing());
  return { examined: investigation.sources, finding };
});

const prepare = Effect.fn(function* (
  permissions: Permissions & { readonly list: DeveloperAuthorization<"sources.list"> },
  { finding: ref, after: chosen, change, ...request }: Request,
) {
  const workspaceId = yield* authorizedWorkspace(permissions);
  if ((yield* requireDeveloper(permissions.list, "sources.list")) !== workspaceId)
    return yield* Effect.fail(new PermissionRefused());
  const { examined, finding } = yield* checkedFinding(workspaceId, ref);
  const present = new Set((yield* sourceCatalog(permissions.list)).map(({ id }) => id));
  // A session that went on can hold Records from after the Change. The Baseline ends where the
  // Investigation did.
  const baseline = new Map(
    examined.filter(({ id }) => present.has(id)).map(({ id, records }) => [id, records]),
  );
  if (baseline.size === 0) return yield* Effect.fail(new BaselineRemoved());

  const later = chosen.filter((id) => !baseline.has(id));
  if (later.length === 0) return yield* Effect.fail(new NothingToAnalyze());
  const sessions = yield* sessionsToAnalyze(permissions.read, [...baseline.keys(), ...later]);
  const before = sessions.flatMap(({ id, records }) => {
    const until = baseline.get(id);
    return until === undefined ? [] : [{ id, records: records.slice(0, until) }];
  });
  const after = sessions.filter(({ id }) => !baseline.has(id));
  const examines = (side: typeof before, afterChange: boolean) =>
    side.map(({ id, records }) => ({ id, records: records.length, afterChange }));
  return {
    workspaceId,
    about: {
      id: nextId(),
      question: null,
      analyst: request.analyst,
      sources: [...examines(before, false), ...examines(after, true)],
      comparison: {
        change,
        finding: ref,
        baselineRemoved: examined.length - baseline.size,
      },
    },
    ask: (onSession) =>
      Effect.map(
        compareSessions({ before, after }, { ...request, change, finding, onSession }),
        (result) => ({ findings: [], result }),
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
