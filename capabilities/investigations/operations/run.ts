import { randomUUID } from "node:crypto";
import { inWorkspace } from "@friction/access";
import type { AuthorizedWorkspaceId } from "@friction/access/core";
import type { analyzeSessions } from "@friction/analysis";
import type { AnalysisPhase, SessionFinding, SessionsComparison } from "@friction/analysis/core";
import { logUnexpected } from "@friction/diagnostics";
import { Cause, Deferred, Effect, Exit, Option, Ref } from "effect";
import { SqlError } from "effect/sql";
import type { InvestigationCancelled } from "../core/errors.ts";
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

type Meaning = {
  readonly outcome: Outcome;
  /** Whether the Investigation is saved even if nothing was sent. Otherwise nothing remains of it. */
  readonly savedUnsent: boolean;
  /** Whether a system that shuts down may have caused it, which signals Friction as well. */
  readonly maybeSignalled: boolean;
};

/** What each way the analyst can fail means for the Investigation. */
const meanings = {
  AnalystUnavailable: { outcome: "failed", savedUnsent: false, maybeSignalled: false },
  AnalystOutdated: { outcome: "failed", savedUnsent: false, maybeSignalled: false },
  AnalystTimedOut: { outcome: "timedOut", savedUnsent: true, maybeSignalled: false },
  AnalystStopped: { outcome: "failed", savedUnsent: true, maybeSignalled: true },
  AnalystFailed: { outcome: "failed", savedUnsent: true, maybeSignalled: true },
  AnalysisRejected: { outcome: "failed", savedUnsent: true, maybeSignalled: false },
} as const satisfies Record<AnalystError["_tag"], Meaning>;

function meaningOf(ended: Ended): Meaning | undefined {
  if (Exit.isSuccess(ended)) return undefined;
  const failure = Option.getOrUndefined(Cause.findErrorOption(ended.cause));
  return failure && meanings[failure["_tag"]];
}

function outcomeOf(ended: Ended): Outcome {
  if (Exit.isSuccess(ended)) return "finished";
  if (Cause.hasInterruptsOnly(ended.cause)) return "cancelled";
  return meaningOf(ended)?.outcome ?? "failed";
}

// A system that shuts down can end the analyst a moment before Friction hears of it.
const signalsDiffer = "250 millis";

function discovered(ended: Ended) {
  if (!Exit.isSuccess(ended)) return [];
  const { findings, result } = ended.value;
  return result ? [result.finding, ...result.others] : findings;
}

/** Saves how it ended. Nothing remains of one whose analyst was missing or too old to start. */
function save(
  workspaceId: AuthorizedWorkspaceId,
  id: InvestigationId,
  ended: Ended,
  wasSent: boolean,
) {
  if (!wasSent && meaningOf(ended)?.savedUnsent === false)
    return removeInvestigation(workspaceId, id);
  return endInvestigation(workspaceId, id, outcomeOf(ended), discovered(ended));
}

/**
 * Runs a prepared Investigation to its end. It is saved however it ends, unless its analyst was
 * missing or too old to start. When only saving fails, it answers all the same, as an interrupted
 * Investigation.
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
            meaningOf(ended)?.maybeSignalled ? Effect.sleep(signalsDiffer) : Effect.void,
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

type RunError = Effect.Error<ReturnType<typeof run>>;
type AnalystTag = keyof typeof meanings;
type SavedTag = {
  [Tag in AnalystTag]: (typeof meanings)[Tag]["savedUnsent"] extends true ? Tag : never;
}[AnalystTag];
type Saved = InvestigationCancelled | Extract<RunError, { readonly _tag: SavedTag }>;

const isAnalystTag = (tag: string): tag is AnalystTag => Object.hasOwn(meanings, tag);

/** Whether an Investigation was saved even if nothing was sent. It then says itself how it ended. */
function wasSaved(error: RunError): error is Saved {
  const tag = error["_tag"];
  return tag === "InvestigationCancelled" || (isAnalystTag(tag) && meanings[tag].savedUnsent);
}

/**
 * Like `run`, but answers with the Investigation's ID as soon as the analyst started, and goes on
 * after its caller left. Whoever reads the Investigation learns how it ended.
 */
export const start = Effect.fn(function* (prepared: Prepared) {
  const { id } = prepared.about;
  const started = yield* Deferred.make<InvestigationId, Exclude<RunError, Saved>>();
  yield* run(prepared, () => Deferred.doneUnsafe(started, Effect.succeed(id))).pipe(
    Effect.as(id),
    Effect.catchIf(wasSaved, () => Effect.succeed(id)),
    logUnexpected("investigations.run", (error) => !SqlError.isSqlError(error)),
    Deferred.into(started),
    Effect.forkDetach,
  );
  return yield* Deferred.await(started);
});
