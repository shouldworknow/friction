import { randomUUID } from "node:crypto";
import { inWorkspace, requireDeveloper, type DeveloperAuthorization } from "@friction/access";
import { type AuthorizedWorkspaceId, PermissionRefused } from "@friction/access/core";
import { analyzeSessions, sessionsToAnalyze } from "@friction/analysis";
import {
  AnalystFailed,
  AnalystOutdated,
  AnalystStopped,
  AnalystTimedOut,
  AnalystUnavailable,
} from "@friction/analysis/core";
import { logUnexpected } from "@friction/diagnostics";
import type { SourceId } from "@friction/sources/core";
import { Cause, Effect, Exit, Option, Ref, Schema } from "effect";
import { InvestigationId, type Investigation, type Outcome } from "../core/investigation.ts";
import {
  createInvestigation,
  endInvestigation,
  removeInvestigation,
} from "../persistence/investigations.ts";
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
type Ended = Exit.Exit<Effect.Success<Analyzed>, Effect.Error<Analyzed>>;

const ranOutOfTime = Schema.is(AnalystTimedOut);
const neverStarted = Schema.is(Schema.Union([AnalystUnavailable, AnalystOutdated]));

const failure = (ended: Ended) =>
  Exit.isSuccess(ended) ? Option.none() : Cause.findErrorOption(ended.cause);

function outcomeOf(ended: Ended): Outcome {
  if (Exit.isSuccess(ended)) return "finished";
  if (Cause.hasInterruptsOnly(ended.cause)) return "cancelled";
  return Option.exists(failure(ended), ranOutOfTime) ? "timedOut" : "failed";
}

// Ctrl+C reaches the analyst as well as Friction, and can end it before Friction hears of it.
const mayBeSignalled = Schema.is(Schema.Union([AnalystStopped, AnalystFailed]));
const signalsDiffer = "250 millis";

/** Saves how it ended. Nothing remains of an Investigation whose analyst couldn't start. */
function save(workspaceId: AuthorizedWorkspaceId, id: InvestigationId, ended: Ended) {
  if (Option.exists(failure(ended), neverStarted)) return removeInvestigation(workspaceId, id);
  const findings = Exit.isSuccess(ended) ? ended.value : [];
  return endInvestigation(workspaceId, id, outcomeOf(ended), findings);
}

/** Both must be for the same Workspace, or one would keep what another one's Records say. */
const authorizedWorkspace = Effect.fn(function* ({ investigate: start, read }: Permissions) {
  const workspaceId = yield* requireDeveloper(start, "investigations.start");
  if ((yield* requireDeveloper(read, "sources.read")) === workspaceId) return workspaceId;
  return yield* Effect.fail(new PermissionRefused());
});

/**
 * Has the analyst examine imported sessions, and saves the Investigation with its Findings. It is
 * saved however it ends, unless nothing could be sent. Stops the analyst if interrupted. When only
 * saving fails, it answers with the Findings all the same, as an interrupted Investigation.
 */
export const investigate = Effect.fn(function* (
  permissions: Permissions,
  { sources, question, ...request }: Request,
) {
  const workspaceId = yield* authorizedWorkspace(permissions);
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
  const isSaved = yield* Ref.make(true);

  const findings = yield* whileUnderWay(id, (isFrictionStopping) =>
    Effect.acquireUseRelease(
      inWorkspace(workspaceId, createInvestigation(workspaceId, { ...about, startedAt })),
      () => analyzeSessions(sessions, { ...request, question }),
      (_, ended) =>
        Effect.andThen(
          Option.exists(failure(ended), mayBeSignalled) ? Effect.sleep(signalsDiffer) : Effect.void,
          Effect.suspend(() =>
            Exit.isFailure(ended) && isFrictionStopping()
              ? Effect.void
              : inWorkspace(workspaceId, save(workspaceId, id, ended)),
          ),
        ).pipe(
          logUnexpected("investigations.save", () => false),
          Effect.catchCause(() => Ref.set(isSaved, false)),
        ),
    ),
  );
  const investigation: Investigation = {
    ...about,
    progress: (yield* Ref.get(isSaved)) ? "finished" : "interrupted",
    startedAt: startedAt.toISOString(),
    records: about.sources.reduce((sum, { records }) => sum + records, 0),
    findings,
  };
  return investigation;
});
