import { randomUUID } from "node:crypto";
import { inWorkspace } from "@friction/access";
import type { AuthorizedWorkspaceId } from "@friction/access/core";
import type { analyzeSessions } from "@friction/analysis";
import {
  type AnalysisPhase,
  AnalystFailed,
  AnalystOutdated,
  AnalystStopped,
  AnalystTimedOut,
  AnalystUnavailable,
  type SessionFinding,
  type SessionsComparison,
} from "@friction/analysis/core";
import { logUnexpected } from "@friction/diagnostics";
import { Cause, Deferred, Effect, Exit, Option, Ref, Schema } from "effect";
import { SqlError } from "effect/sql";
import { type Investigation, InvestigationId, type Outcome } from "../core/investigation.ts";
import {
  createInvestigation,
  endInvestigation,
  removeInvestigation,
  type Started,
} from "../persistence/investigations.ts";
import { whileUnderWay } from "./under-way.ts";

type Discovered = {
  readonly findings: readonly SessionFinding[];
  /** What a Comparison found instead. */
  readonly result: SessionsComparison | null;
};
type AnalystError = Effect.Error<ReturnType<typeof analyzeSessions>>;

export const nextId = () => InvestigationId.make(`inv_${randomUUID()}`);

/** An Investigation that is ready to start. Nothing is sent or saved yet. */
export type Prepared = {
  readonly workspaceId: AuthorizedWorkspaceId;
  readonly about: Omit<Started, "startedAt">;
  /** Asks the analyst, and says which phase of the Analysis begins. */
  readonly ask: (
    onPhase: (phase: AnalysisPhase) => void,
  ) => Effect.Effect<Discovered, AnalystError>;
};

type Ended = Exit.Exit<Discovered, AnalystError>;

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

function discovered(ended: Ended) {
  if (!Exit.isSuccess(ended)) return [];
  const { findings, result } = ended.value;
  return result ? [result.finding, ...result.others] : findings;
}

/** Saves how it ended. Nothing remains of an Investigation that sent nothing to an analyst. */
function save(
  workspaceId: AuthorizedWorkspaceId,
  id: InvestigationId,
  ended: Ended,
  wasSent: boolean,
) {
  if (!wasSent && Option.exists(failure(ended), neverStarted))
    return removeInvestigation(workspaceId, id);
  return endInvestigation(workspaceId, id, outcomeOf(ended), discovered(ended));
}

/**
 * Runs a prepared Investigation to its end. It is saved however it ends, unless nothing could be
 * sent. When only saving fails, it answers all the same, as an interrupted Investigation.
 */
export const run = Effect.fn(function* (
  { workspaceId, about, ask }: Prepared,
  onStart?: () => void,
) {
  const { id } = about;
  const startedAt = new Date();
  const isSaved = yield* Ref.make(true);
  const { findings, result } = yield* whileUnderWay(
    workspaceId,
    id,
    ({ isFrictionStopping, noteChecking }) => {
      let wasSent = false;
      const onPhase = (phase: AnalysisPhase) => {
        wasSent = true;
        if (phase === "checking") noteChecking();
        else onStart?.();
      };
      return Effect.acquireUseRelease(
        inWorkspace(workspaceId, createInvestigation(workspaceId, { ...about, startedAt })),
        () => ask(onPhase),
        (_, ended) =>
          Effect.andThen(
            Option.exists(failure(ended), mayBeSignalled)
              ? Effect.sleep(signalsDiffer)
              : Effect.void,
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
    },
  );
  const investigation: Investigation = {
    ...about,
    progress: (yield* Ref.get(isSaved)) ? "finished" : "interrupted",
    startedAt: startedAt.toISOString(),
    records: about.sources.reduce((sum, { records }) => sum + records, 0),
    findings,
    comparison: about.comparison && { ...about.comparison, result },
    checkingSince: null,
  };
  return investigation;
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
 * Like `run`, but answers with the Investigation's ID as soon as the analyst started, and goes on
 * after its caller left. Whoever reads the Investigation learns how it ended.
 */
export const start = Effect.fn(function* (prepared: Prepared) {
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
