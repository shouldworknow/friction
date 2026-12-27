import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { SessionFindings, SessionsComparison } from "@friction/analysis/core";
import { Effect, Schema } from "effect";
import { UnreadableInvestigation } from "../core/errors.ts";
import {
  progressOf,
  type Investigation,
  type InvestigationId,
  type InvestigationSummary,
} from "../core/investigation.ts";
import {
  checked,
  examinedSources,
  investigations,
  savedFindings,
} from "../persistence/investigations.ts";
import { query } from "../persistence/query.ts";
import { checkingSince } from "./under-way.ts";

type IsUnderWay = (id: InvestigationId) => boolean;

export const loadSummaries = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  isUnderWay: IsUnderWay,
  id?: InvestigationId,
) {
  const all = investigations(workspaceId);
  const rows = yield* query(id === undefined ? all : all.where("id", "=", id));
  return rows.map(
    ({ outcome, startedAt, change, improvements, regressions, unchanged, unclear, ...row }) =>
      ({
        ...row,
        progress: progressOf(outcome, isUnderWay(row.id)),
        startedAt: startedAt.toISOString(),
        comparison:
          change === null
            ? null
            : {
                change,
                improvements,
                regressions,
                unchanged: unchanged > 0,
                unclear: unclear > 0,
              },
      }) satisfies InvestigationSummary,
  );
});

// The cause would quote the Findings.
const readable = <A, E, R>(decoded: Effect.Effect<A, E, R>) =>
  Effect.mapError(decoded, () => new UnreadableInvestigation());

/** A Comparison saves the Finding's difference first, and what else differs after it. */
const loadComparison = Effect.fn(function* (id: InvestigationId, saved: readonly unknown[]) {
  const [about] = yield* checked(id);
  if (!about) return null;
  const { change, investigation, number, baselineRemoved } = about;
  const [finding, ...others] = saved;
  return {
    change,
    finding: investigation === null || number === null ? null : { investigation, number },
    baselineRemoved,
    result:
      saved.length === 0
        ? null
        : yield* readable(Schema.decodeUnknownEffect(SessionsComparison)({ finding, others })),
  };
});

/** An Investigation in full, or nothing when the Workspace doesn't have it. */
export const load = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  isUnderWay: IsUnderWay,
  id: InvestigationId,
) {
  const [summary] = yield* loadSummaries(workspaceId, isUnderWay, id);
  if (!summary) return undefined;
  const saved = (yield* savedFindings(id)).map(({ finding }) => finding);
  const comparison = yield* loadComparison(id, saved);
  const findings = comparison
    ? []
    : yield* readable(Schema.decodeUnknownEffect(SessionFindings)(saved));
  const investigation: Investigation = {
    ...summary,
    sources: yield* examinedSources(id),
    findings,
    comparison,
    checkingSince: (yield* checkingSince(id))?.toISOString() ?? null,
  };
  return investigation;
});
