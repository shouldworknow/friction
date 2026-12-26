import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { SessionFindings } from "@friction/analysis/core";
import { Effect, Schema } from "effect";
import {
  progressOf,
  type Investigation,
  type InvestigationId,
  type InvestigationSummary,
} from "../core/investigation.ts";
import { examinedSources, investigations, savedFindings } from "../persistence/investigations.ts";
import { query } from "../persistence/query.ts";
import { isUnderWay } from "./under-way.ts";

export const loadSummaries = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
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
export const load = Effect.fn(function* (workspaceId: AuthorizedWorkspaceId, id: InvestigationId) {
  const [summary] = yield* loadSummaries(workspaceId, id);
  if (!summary) return undefined;
  const findings = yield* Schema.decodeUnknownEffect(SessionFindings)(
    (yield* savedFindings(id)).map(({ finding }) => finding),
  );
  const investigation: Investigation = {
    ...summary,
    sources: yield* examinedSources(id),
    findings,
  };
  return investigation;
});
