import { randomUUID } from "node:crypto";
import { inWorkspace } from "@friction/access";
import type { AuthorizedWorkspaceId } from "@friction/access/core";
import type { AnalysisPhase } from "@friction/analysis/core";
import { logUnexpected } from "@friction/diagnostics";
import { Cause, Deferred, Effect, Exit, Option, Result } from "effect";
import { SqlError } from "effect/sql";
import {
  type AnalystError,
  type Answer,
  type Discovered,
  type Ending,
  endingOf,
  type NeverStarted,
  mayBeShutdown,
} from "../core/ending.ts";
import type { InvestigationCancelled } from "../core/errors.ts";
import { type Investigation, InvestigationId } from "../core/investigation.ts";
import {
  createInvestigation,
  endInvestigation,
  removeInvestigation,
  type Started,
} from "../persistence/investigations.ts";
import { whileUnderWay } from "./under-way.ts";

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

function answerOf(exit: Exit.Exit<Discovered, AnalystError>): Answer {
  if (Exit.isSuccess(exit)) return Result.succeed(exit.value);
  if (Cause.hasInterruptsOnly(exit.cause)) return Result.fail({ _tag: "CalledOff" });
  const error = Cause.findErrorOption(exit.cause);
  return Result.fail(Option.getOrElse(error, () => ({ _tag: "Fault" as const })));
}

function save(workspaceId: AuthorizedWorkspaceId, id: InvestigationId, ending: Ending) {
  if (ending.kind === "leftOpen") return Effect.void;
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
const conduct = Effect.fn(function* ({ workspaceId, about, ask }: Prepared, onStart?: () => void) {
  const startedAt = new Date();
  return yield* whileUnderWay(workspaceId, about.id, ({ noteChecking, isFrictionStopping }) =>
    // Only the analyst can be interrupted. An Investigation that started is always seen to its end.
    Effect.uninterruptibleMask(
      Effect.fnUntraced(function* (interruptible) {
        yield* inWorkspace(workspaceId, createInvestigation(workspaceId, { ...about, startedAt }));

        let wasSent = false;
        const onPhase = (phase: AnalysisPhase) => {
          wasSent = true;
          if (phase === "checking") noteChecking();
          else onStart?.();
        };
        const exit = yield* Effect.exit(interruptible(ask(onPhase)));

        const answer = answerOf(exit);
        const ending = endingOf(answer, {
          wasSent,
          isFrictionStopping: yield* isFrictionStopping({ awaitWord: mayBeShutdown(answer) }),
        });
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

/** Runs a prepared Investigation to its end. Answers with it, and with whether it was saved. */
export const run = Effect.fn(function* (prepared: Prepared) {
  const { about } = prepared;
  const { startedAt, exit, isSaved } = yield* conduct(prepared);
  const { findings, result } = yield* exit;
  const investigation: Investigation = {
    ...about,
    progress: "finished",
    startedAt: startedAt.toISOString(),
    records: about.sources.reduce((sum, { records }) => sum + records, 0),
    findings,
    comparison: about.comparison && { ...about.comparison, result },
    checkingSince: null,
  };
  return { investigation, isSaved };
});

type ConductError = Effect.Error<ReturnType<typeof conduct>>;
type StartError = NeverStarted | Exclude<ConductError, InvestigationCancelled>;

/**
 * Like `run`, but answers with the Investigation's ID as soon as the analyst started, and goes on
 * after its caller left. Whoever reads the Investigation learns how it ended.
 */
export const start = Effect.fn(function* (prepared: Prepared) {
  const { id } = prepared.about;
  const started = yield* Deferred.make<InvestigationId, StartError>();
  yield* conduct(prepared, () => Deferred.doneUnsafe(started, Effect.succeed(id))).pipe(
    Effect.flatMap(({ exit, ending }) =>
      ending.kind === "discarded" ? Effect.fail(ending.because) : Effect.ignore(exit),
    ),
    Effect.catchTag("InvestigationCancelled", () => Effect.void),
    Effect.as(id),
    logUnexpected("investigations.run", (error) => !SqlError.isSqlError(error)),
    Deferred.into(started),
    Effect.forkDetach,
  );
  return yield* Deferred.await(started);
});
