import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { SessionFindings } from "@friction/analysis/core";
import { Effect, Schema } from "effect";
import { UnreadableInvestigation } from "../core/errors.ts";
import {
  progressOf,
  type Investigation,
  type InvestigationId,
  type InvestigationSummary,
} from "../core/investigation.ts";
import { examinedSources, investigations, savedFindings } from "../persistence/investigations.ts";
import { query } from "../persistence/query.ts";
import type { noteUnderWay } from "./under-way.ts";

export const loadSummaries = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  isUnderWay: ReturnType<typeof noteUnderWay>,
  id?: InvestigationId,
) {
  const all = investigations(workspaceId);
  const rows = yield* query(id === undefined ? all : all.where("id", "=", id));
  return rows.map(({ outcome, startedAt, ...row }): InvestigationSummary => ({
    ...row,
    progress: progressOf(outcome, isUnderWay(row.id)),
    startedAt: startedAt.toISOString(),
  }));
});

/** An Investigation in full, or nothing when the Workspace doesn't have it. */
export const load = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  isUnderWay: ReturnType<typeof noteUnderWay>,
  id: InvestigationId,
) {
  const [summary] = yield* loadSummaries(workspaceId, isUnderWay, id);
  if (!summary) return undefined;
  const saved = (yield* savedFindings(id)).map(({ finding }) => finding);
  // The cause would quote the Findings.
  const findings = yield* Schema.decodeUnknownEffect(SessionFindings)(saved).pipe(
    Effect.mapError(() => new UnreadableInvestigation()),
  );
  const investigation: Investigation = {
    ...summary,
    sources: yield* examinedSources(id),
    findings,
  };
  return investigation;
});
