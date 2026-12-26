import { Deferred, Effect } from "effect";
import type { InvestigationId } from "../core/investigation.ts";

// The analysts run in this process, so it alone knows which Investigations are under way. One that
// a stopped server left without an outcome isn't here, which shows that it was interrupted.
const running = new Map<InvestigationId, Deferred.Deferred<never>>();

/**
 * Says which Investigations are under way, for what is read next. An Investigation can end while
 * its row is being read, so it counts if it was under way before.
 */
export function noteUnderWay() {
  const before = new Set(running.keys());
  return (id: InvestigationId) => before.has(id) || running.has(id);
}

/** Runs the work until it's done or Friction stops. It learns which, to save how it ended. */
export function whileUnderWay<A, E, R>(
  id: InvestigationId,
  work: (isFrictionStopping: () => boolean) => Effect.Effect<A, E, R>,
) {
  return Effect.acquireUseRelease(
    Effect.sync(() => {
      const stopped = Deferred.makeUnsafe<never>();
      running.set(id, stopped);
      return stopped;
    }),
    (stopped) =>
      Effect.raceFirst(
        work(() => Deferred.isDoneUnsafe(stopped)),
        Deferred.await(stopped),
      ),
    () => Effect.sync(() => running.delete(id)),
  );
}

/** Ends whatever is under way because Friction stops, which leaves each without an outcome. */
export const interruptInvestigations = Effect.suspend(() =>
  Effect.forEach([...running.values()], Deferred.interrupt, { discard: true }),
);
