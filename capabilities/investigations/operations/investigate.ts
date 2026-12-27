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
import { Cause, Deferred, Effect, Exit, Option, Ref, Schema } from "effect";
import { SqlError } from "effect/sql";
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

/** Saves how it ended. Nothing remains of an Investigation that sent nothing to an analyst. */
function save(
  workspaceId: AuthorizedWorkspaceId,
  id: InvestigationId,
  ended: Ended,
  wasSent: boolean,
) {
  if (!wasSent && Option.exists(failure(ended), neverStarted))
    return removeInvestigation(workspaceId, id);
  const findings = Exit.isSuccess(ended) ? ended.value : [];
  return endInvestigation(workspaceId, id, outcomeOf(ended), findings);
}

/** Both must be for the same Workspace, or one would keep what another one's Records say. */
const authorizedWorkspace = Effect.fn(function* ({ investigate: start, read }: Permissions) {
  const workspaceId = yield* requireDeveloper(start, "investigations.start");
  if ((yield* requireDeveloper(read, "sources.read")) === workspaceId) return workspaceId;
  return yield* Effect.fail(new PermissionRefused());
});

/** Reads what the analyst gets, before anything is sent or saved. */
const prepare = Effect.fn(function* (
  permissions: Permissions,
  { sources, question, ...request }: Request,
) {
  const workspaceId = yield* authorizedWorkspace(permissions);
  const sessions = yield* sessionsToAnalyze(permissions.read, sources);
  const about = {
    id: InvestigationId.make(`inv_${randomUUID()}`),
    question: question ?? null,
    analyst: request.analyst,
    sources: sessions.map((session) => ({ id: session.id, records: session.records.length })),
  };
  return { workspaceId, sessions, about, request: { ...request, question } };
});
type Prepared = Effect.Success<ReturnType<typeof prepare>>;

const run = Effect.fn(function* (
  { workspaceId, sessions, about, request }: Prepared,
  onStart?: () => void,
) {
  const { id } = about;
  const startedAt = new Date();
  const isSaved = yield* Ref.make(true);
  const findings = yield* whileUnderWay(workspaceId, id, ({ isFrictionStopping, noteSession }) => {
    let wasSent = false;
    const onSession = () => {
      wasSent = true;
      noteSession();
      onStart?.();
    };
    return Effect.acquireUseRelease(
      inWorkspace(workspaceId, createInvestigation(workspaceId, { ...about, startedAt })),
      () => analyzeSessions(sessions, { ...request, onSession }),
      (_, ended) =>
        Effect.andThen(
          Option.exists(failure(ended), mayBeSignalled) ? Effect.sleep(signalsDiffer) : Effect.void,
          Effect.suspend(() =>
            Exit.isFailure(ended) && isFrictionStopping()
              ? Effect.void
              : inWorkspace(workspaceId, save(workspaceId, id, ended, wasSent)),
          ),
        ).pipe(
          logUnexpected("investigations.save", () => false),
          Effect.catchCause(() => Ref.set(isSaved, false)),
        ),
    );
  });
  const investigation: Investigation = {
    ...about,
    progress: (yield* Ref.get(isSaved)) ? "finished" : "interrupted",
    startedAt: startedAt.toISOString(),
    records: about.sources.reduce((sum, { records }) => sum + records, 0),
    findings,
    checkingSince: null,
  };
  return investigation;
});

/**
 * Has the analyst examine imported sessions, and saves the Investigation with its Findings. It is
 * saved however it ends, unless nothing could be sent. Stops the analyst if interrupted. When only
 * saving fails, it answers with the Findings all the same, as an interrupted Investigation.
 */
export const investigate = Effect.fn(function* (permissions: Permissions, request: Request) {
  return yield* run(yield* prepare(permissions, request));
});

// The Investigation was saved before any of these, and says itself how it ended.
const savedTags = [
  "AnalystTimedOut",
  "AnalystStopped",
  "AnalystFailed",
  "AnalysisRejected",
  "InvestigationCancelled",
] as const;
type NeverStarted =
  Effect.Error<ReturnType<typeof run>> extends infer Failure
    ? Failure extends { readonly _tag: (typeof savedTags)[number] }
      ? never
      : Failure
    : never;

/**
 * Like `investigate`, but answers with the Investigation's ID as soon as the analyst started, and
 * goes on after its caller left. Whoever reads the Investigation learns how it ended.
 */
export const startInvestigation = Effect.fn(function* (permissions: Permissions, request: Request) {
  const prepared = yield* prepare(permissions, request);
  const { id } = prepared.about;
  const started = yield* Deferred.make<InvestigationId, NeverStarted>();
  yield* run(prepared, () => Deferred.doneUnsafe(started, Effect.succeed(id))).pipe(
    Effect.as(id),
    Effect.catchTag(savedTags, () => Effect.succeed(id)),
    logUnexpected("investigations.run", (error) => !SqlError.isSqlError(error)),
    Deferred.into(started),
    Effect.forkDetach,
  );
  return yield* Deferred.await(started);
});
