import { randomUUID } from "node:crypto";
import { inWorkspace, requireDeveloper, type DeveloperAuthorization } from "@friction/access";
import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { analyzeSessions, sessionsToAnalyze } from "@friction/analysis";
import { AnalystTimedOut } from "@friction/analysis/core";
import type { SourceId } from "@friction/sources/core";
import { Cause, Effect, Exit, Option, Schema } from "effect";
import { InvestigationId, type Investigation, type Outcome } from "../core/investigation.ts";
import { createInvestigation, endInvestigation } from "../persistence/investigations.ts";
import { whileUnderWay } from "./under-way.ts";

type Permissions = {
  readonly investigate: DeveloperAuthorization<"investigations.start">;
  readonly read: DeveloperAuthorization<"sources.read">;
};

type Request = Omit<Parameters<typeof analyzeSessions>[1], "question"> & {
  /** Every Source of the Workspace, unless some are named. */
  readonly sources: readonly SourceId[] | undefined;
  readonly question: string | undefined;
};

type Analyzed = ReturnType<typeof analyzeSessions>;

const ranOutOfTime = Schema.is(AnalystTimedOut);

function outcomeOf(cause: Cause.Cause<Effect.Error<Analyzed>>): Outcome {
  if (Cause.hasInterruptsOnly(cause)) return "cancelled";
  return Option.exists(Cause.findErrorOption(cause), ranOutOfTime) ? "timedOut" : "failed";
}

function save(
  workspaceId: AuthorizedWorkspaceId,
  id: InvestigationId,
  ended: Exit.Exit<Effect.Success<Analyzed>, Effect.Error<Analyzed>>,
) {
  const [outcome, findings] = Exit.isSuccess(ended)
    ? (["finished", ended.value] as const)
    : [outcomeOf(ended.cause), []];
  return inWorkspace(workspaceId, endInvestigation(workspaceId, id, outcome, findings));
}

/**
 * Has the analyst examine imported sessions, and saves the Investigation with its Findings. It is
 * saved however it ends, unless nothing could be sent. Stops the analyst if interrupted.
 */
export const investigate = Effect.fn(function* (
  permissions: Permissions,
  { sources, question, ...request }: Request,
) {
  const workspaceId = yield* requireDeveloper(permissions.investigate, "investigations.start");
  const sessions = yield* sessionsToAnalyze(permissions.read, sources);
  const { analyst } = request;
  const id = InvestigationId.make(`inv_${randomUUID()}`);
  const startedAt = new Date();
  const about = {
    id,
    question: question ?? null,
    analyst,
    sources: sessions.map((session) => ({ id: session.id, records: session.records.length })),
  };

  const findings = yield* whileUnderWay(
    id,
    Effect.andThen(
      inWorkspace(workspaceId, createInvestigation(workspaceId, { ...about, startedAt })),
      analyzeSessions(sessions, { ...request, question }).pipe(
        Effect.onExit((ended) => save(workspaceId, id, ended)),
      ),
    ),
  );
  const investigation: Investigation = {
    ...about,
    progress: "finished",
    startedAt: startedAt.toISOString(),
    records: about.sources.reduce((sum, { records }) => sum + records, 0),
    findings,
  };
  return investigation;
});
