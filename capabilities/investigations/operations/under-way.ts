import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { Context, Deferred, Effect, Fiber } from "effect";
import { AnotherUnderWay, InvestigationCancelled } from "../core/errors.ts";
import type { InvestigationId } from "../core/investigation.ts";

interface Running {
  readonly workspaceId: AuthorizedWorkspaceId;
  /** When the analyst began to check what it found. */
  checkingSince: Date | undefined;
  /** Calls off the analyst. */
  readonly ending: Deferred.Deferred<never, InvestigationCancelled>;
  readonly ended: Deferred.Deferred<void>;
}

interface Host {
  readonly running: Map<InvestigationId, Running>;
  stopping: boolean;
}

const createHost = (): Host => ({ running: new Map(), stopping: false });

// The analysts run in the server's process, so it alone knows which Investigations are under way.
// One that a stopped server left without an outcome isn't here, which shows that it was interrupted.
const CurrentHost = Context.Reference<Host>("@friction/investigations/Host", {
  defaultValue: createHost,
});

const end = ({ ending, ended }: Running) =>
  Effect.andThen(Deferred.interrupt(ending), Deferred.await(ended));

/**
 * Lets a server run Investigations until it stops. `stop` ends whatever is under way, which leaves
 * each without an outcome, and whatever would start from then on.
 */
export function hostInvestigations() {
  const host = createHost();
  const stop = Effect.suspend(() => {
    host.stopping = true;
    return Effect.forEach([...host.running.values()], end, {
      concurrency: "unbounded",
      discard: true,
    });
  });
  return { context: Context.make(CurrentHost, host), stop };
}

/**
 * Says which Investigations are under way, for what is read next. An Investigation can end while
 * its row is being read, so it counts if it was under way before.
 */
export const noteUnderWay = Effect.map(CurrentHost, ({ running }) => {
  const before = new Set(running.keys());
  return (id: InvestigationId) => before.has(id) || running.has(id);
});

/** When the analyst began to check what it found, if it's still at it. */
export const checkingSince = (id: InvestigationId) =>
  Effect.map(CurrentHost, ({ running }) => running.get(id)?.checkingSince);

const begin = Effect.fn(function* (workspaceId: AuthorizedWorkspaceId, id: InvestigationId) {
  const { running, stopping } = yield* CurrentHost;
  if (stopping) return yield* Effect.interrupt;
  if ([...running.values()].some((other) => other.workspaceId === workspaceId))
    return yield* Effect.fail(new AnotherUnderWay());
  const investigation: Running = {
    workspaceId,
    checkingSince: undefined,
    ending: Deferred.makeUnsafe(),
    ended: Deferred.makeUnsafe(),
  };
  running.set(id, investigation);
  return investigation;
});

// A system that shuts down can end the analyst a moment before Friction hears of it.
const signalsDiffer = "250 millis";

export interface Course {
  /** Has the analyst work until it's done, or until someone cancels or Friction stops. */
  readonly untilCalledOff: <A, E, R>(
    analyst: Effect.Effect<A, E, R>,
  ) => Effect.Effect<A, E | InvestigationCancelled, R>;
  /** Whether Friction is stopping. `awaitWord` first gives it the time to hear of a shutdown. */
  readonly isFrictionStopping: (options: { awaitWord: boolean }) => Effect.Effect<boolean>;
  /** Notes that the analyst begins to check what it found. */
  readonly noteChecking: () => void;
}

/** Stops the analyst when the Investigation is called off, and waits until it has stopped. */
const untilEnding =
  ({ ending }: Running): Course["untilCalledOff"] =>
  (analyst) =>
    Effect.acquireUseRelease(
      Effect.forkChild(analyst),
      (working) => Effect.raceFirst(Fiber.join(working), Deferred.await(ending)),
      Fiber.interrupt,
    );

/**
 * Runs the work of an Investigation. Refuses while another one of the Workspace is under way.
 * Calling it off stops only the analyst. The work goes on, to save how the Investigation ended.
 */
export const whileUnderWay = Effect.fn(function* <A, E, R>(
  workspaceId: AuthorizedWorkspaceId,
  id: InvestigationId,
  work: (course: Course) => Effect.Effect<A, E, R>,
) {
  const host = yield* CurrentHost;
  return yield* Effect.acquireUseRelease(
    begin(workspaceId, id),
    (investigation) =>
      work({
        untilCalledOff: untilEnding(investigation),
        isFrictionStopping: ({ awaitWord }) =>
          Effect.andThen(
            awaitWord ? Effect.sleep(signalsDiffer) : Effect.void,
            Effect.sync(() => host.stopping),
          ),
        noteChecking: () => {
          investigation.checkingSince = new Date();
        },
      }),
    ({ ended }) =>
      Effect.suspend(() => {
        host.running.delete(id);
        return Deferred.succeed(ended, undefined);
      }),
  );
});

/** Stops the analyst, and waits until how it ended is saved. Does nothing if it isn't under way. */
export const cancel = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  id: InvestigationId,
) {
  const { running } = yield* CurrentHost;
  const investigation = running.get(id);
  if (investigation?.workspaceId !== workspaceId) return;
  yield* Deferred.fail(investigation.ending, new InvestigationCancelled());
  yield* Deferred.await(investigation.ended);
});
