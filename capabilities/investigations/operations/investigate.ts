import { requireDeveloper, type DeveloperAuthorization } from "@friction/access";
import { PermissionRefused } from "@friction/access/core";
import { analyzeSessions, sessionsToAnalyze } from "@friction/analysis";
import type { SourceId } from "@friction/sources/core";
import { Effect } from "effect";
import { nextId, type Prepared, run, start } from "./run.ts";

export type Permissions = {
  readonly investigate: DeveloperAuthorization<"investigations.start">;
  readonly read: DeveloperAuthorization<"sources.read">;
};

type Request = Omit<Parameters<typeof analyzeSessions>[1], "question"> & {
  /** Every Source of the Workspace, unless some are named. */
  readonly sources: readonly SourceId[] | undefined;
  readonly question: string | undefined;
};

/** Both must be for the same Workspace, or one would keep what another one's Records say. */
export const authorizedWorkspace = Effect.fn(function* ({
  investigate: starting,
  read,
}: Permissions) {
  const workspaceId = yield* requireDeveloper(starting, "investigations.start");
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
  return {
    workspaceId,
    about: {
      id: nextId(),
      question: question ?? null,
      analyst: request.analyst,
      sources: sessions.map(({ id, records }) => ({
        id,
        records: records.length,
        afterChange: false,
      })),
      comparison: null,
    },
    ask: (onSession) =>
      Effect.map(analyzeSessions(sessions, { ...request, question, onSession }), (findings) => ({
        findings,
        result: null,
      })),
  } satisfies Prepared;
});

/**
 * Has the analyst examine imported sessions, and saves the Investigation with its Findings. It is
 * saved however it ends, unless nothing could be sent. Stops the analyst if interrupted. When only
 * saving fails, it answers with the Findings all the same, as an interrupted Investigation.
 */
export const investigate = Effect.fn(function* (permissions: Permissions, request: Request) {
  return yield* run(yield* prepare(permissions, request));
});

/**
 * Like `investigate`, but answers with the Investigation's ID as soon as the analyst started, and
 * goes on after its caller left. Whoever reads the Investigation learns how it ended.
 */
export const startInvestigation = Effect.fn(function* (permissions: Permissions, request: Request) {
  return yield* start(yield* prepare(permissions, request));
});
