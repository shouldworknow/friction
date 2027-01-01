import { requireWorkspaceDeveloper, type WorkspaceDeveloper } from "@friction/access";
import { analyzeSessions, sessionsToAnalyze } from "@friction/analysis";
import type { SourceId } from "@friction/sources/core";
import { Effect } from "effect";
import type { QuestionInvestigation } from "../core/investigation.ts";
import { nextId, type Prepared, run, start } from "./run.ts";

type Request = Omit<Parameters<typeof analyzeSessions>[1], "question"> & {
  /** Every Source of the Workspace, unless some are named. */
  readonly sources: readonly SourceId[] | undefined;
  readonly question: string | undefined;
};

/** Reads what the analyst gets, before anything is sent or saved. */
const prepare = Effect.fn(function* (
  developer: WorkspaceDeveloper,
  { sources, question, ...request }: Request,
) {
  const workspaceId = yield* requireWorkspaceDeveloper(developer, "investigations.start");
  const sessions = yield* sessionsToAnalyze(developer, sources);
  return {
    workspaceId,
    about: {
      kind: "question",
      id: nextId(),
      question: question ?? null,
      analyst: request.analyst,
      sources: sessions.map(({ id, records }) => ({ id, records: records.length })),
    },
    ask: (onPhase) =>
      Effect.map(analyzeSessions(sessions, { ...request, question, onPhase }), (findings) => ({
        findings,
      })),
  } satisfies Prepared;
});

/**
 * Has the analyst examine imported sessions, and saves the Investigation with its Findings. It is
 * saved however it ends, unless nothing could be sent. Stops the analyst if interrupted. When only
 * saving fails, it answers with the Investigation all the same, and `isSaved` is false.
 */
export const investigate = Effect.fn(function* (developer: WorkspaceDeveloper, request: Request) {
  const prepared = yield* prepare(developer, request);
  const { startedAt, exit, isSaved } = yield* run(prepared);
  const { findings } = yield* exit;
  const { about } = prepared;
  const investigation: QuestionInvestigation = {
    ...about,
    progress: "finished",
    startedAt: startedAt.toISOString(),
    records: about.sources.reduce((sum, { records }) => sum + records, 0),
    findings,
    checkingSince: null,
  };
  return { investigation, isSaved };
});

/**
 * Like `investigate`, but answers with the Investigation's ID as soon as the analyst started, and
 * goes on after its caller left. Whoever reads the Investigation learns how it ended.
 */
export const startInvestigation = Effect.fn(function* (
  developer: WorkspaceDeveloper,
  request: Request,
) {
  return yield* start(yield* prepare(developer, request));
});
