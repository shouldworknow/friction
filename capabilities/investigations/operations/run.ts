import { randomUUID } from "node:crypto";
import { inWorkspace } from "@friction/access";
import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { analysisMethod } from "@friction/analysis";
import type { AnalysisPhase } from "@friction/analysis/core";
import { logUnexpected } from "@friction/diagnostics";
import { Cause, Deferred, Effect, Exit, Option, Result } from "effect";
import { SqlError } from "effect/sql";
import type { Discovered } from "../core/discovered.ts";
import {
  type AnalystError,
  type Answer,
  type Ending,
  endingOf,
  type NeverStarted,
  mayBeShutdown,
} from "../core/ending.ts";
import type { InvestigationCancelled } from "../core/errors.ts";
import { InvestigationId } from "../core/investigation.ts";
import {
  createInvestigation,
  endInvestigation,
  type NewInvestigation,
  removeInvestigation,
} from "../persistence/investigations.ts";
import { whileUnderWay } from "./under-way.ts";

export const nextId = () => InvestigationId.make(`inv_${randomUUID()}`);

/** An Investigation that is ready to start. Nothing is sent or saved yet. */
export type Prepared<Found extends Discovered = Discovered> = {
  readonly workspaceId: AuthorizedWorkspaceId;
  readonly about: NewInvestigation;
  /** Asks the analyst, and says which phase of the Analysis begins. */
  readonly ask: (onPhase: (phase: AnalysisPhase) => void) => Effect.Effect<Found, AnalystError>;
};

function answerOf(exit: Exit.Exit<Discovered, AnalystError | InvestigationCancelled>): Answer {
  if (Exit.isSuccess(exit)) return Result.succeed(exit.value);
  if (Cause.hasInterruptsOnly(exit.cause)) return Result.fail({ _tag: "CalledOff" });
  const error = Cause.findErrorOption(exit.cause);
  return Result.fail(Option.getOrElse(error, () => ({ _tag: "Fault" as const })));
}

function save(
  workspaceId: AuthorizedWorkspaceId,
  id: InvestigationId,
  ending: Exclude<Ending, { kind: "leftOpen" }>,
) {
  return inWorkspace(
    workspaceId,
    ending.kind === "discarded"
      ? removeInvestigation(workspaceId, id)
      : endInvestigation(workspaceId, id, ending.outcome, ending.findings),
  );
}

/**
 * Runs a prepared Investigation until its analyst is done, and saves how it ended. When only saving
 * fails, it answers all the same, with `isSaved` false.
 */
export const run = Effect.fn(function* <Found extends Discovered>(
  { workspaceId, about, ask }: Prepared<Found>,
  onStart?: () => void,
) {
  const startedAt = new Date();
  return yield* whileUnderWay(workspaceId, about.id, (course) =>
    // Only the analyst can be interrupted. An Investigation that started is always seen to its end.
    Effect.uninterruptibleMask(
      Effect.fnUntraced(function* (interruptible) {
        const method = analysisMethod(about.analyst, about.kind);
        yield* inWorkspace(
          workspaceId,
          createInvestigation(workspaceId, about, { startedAt, ...method }),
        );

        let wasSent = false;
        const onPhase = (phase: AnalysisPhase) => {
          wasSent = true;
          if (phase === "checking") course.noteChecking();
          else onStart?.();
        };
        const exit = yield* Effect.exit(interruptible(course.untilCalledOff(ask(onPhase))));

        const answer = answerOf(exit);
        const ending = endingOf(answer, {
          wasSent,
          isFrictionStopping: yield* course.isFrictionStopping({
            awaitWord: mayBeShutdown(answer),
          }),
        });
        // It counts as interrupted, so whoever waits is too, even if the analyst seemed to fail.
        if (ending.kind === "leftOpen") return yield* Effect.interrupt;
        const isSaved = yield* save(workspaceId, about.id, ending).pipe(
          Effect.as(true),
          logUnexpected("investigations.save", () => false),
          Effect.catchCause(() => Effect.succeed(false)),
        );
        return { startedAt, exit, ending, isSaved };
      }),
    ),
  );
});

type RunError = Effect.Error<ReturnType<typeof run>>;
type StartError = NeverStarted | RunError;

/**
 * Like `run`, but answers with the Investigation's ID as soon as the analyst started, and goes on
 * after its caller left. Whoever reads the Investigation learns how it ended.
 */
export const start = Effect.fn(function* (prepared: Prepared) {
  const { id } = prepared.about;
  const started = yield* Deferred.make<InvestigationId, StartError>();
  yield* run(prepared, () => Deferred.doneUnsafe(started, Effect.succeed(id))).pipe(
    Effect.flatMap(({ exit, ending }) =>
      ending.kind === "discarded" ? Effect.fail(ending.because) : Effect.ignore(exit),
    ),
    Effect.as(id),
    logUnexpected("investigations.run", (error) => !SqlError.isSqlError(error)),
    Deferred.into(started),
    Effect.forkDetach,
  );
  return yield* Deferred.await(started);
});
