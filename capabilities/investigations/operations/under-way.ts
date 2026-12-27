import { Context, Deferred, Effect } from "effect";
import type { InvestigationId } from "../core/investigation.ts";

interface Host {
  readonly running: Map<InvestigationId, Deferred.Deferred<never>>;
  stopping: boolean;
}

const createHost = (): Host => ({ running: new Map(), stopping: false });

// The analysts run in the server's process, so it alone knows which Investigations are under way.
// One that a stopped server left without an outcome isn't here, which shows that it was interrupted.
const CurrentHost = Context.Reference<Host>("@friction/investigations/Host", {
  defaultValue: createHost,
});

/**
 * Lets a server run Investigations until it stops. `stop` ends whatever is under way, which leaves
 * each without an outcome, and whatever would start from then on.
 */
export function hostInvestigations() {
  const host = createHost();
  const stop = Effect.suspend(() => {
    host.stopping = true;
    return Effect.forEach([...host.running.values()], Deferred.interrupt, { discard: true });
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

/** Runs the work until it's done or Friction stops. It learns which, to save how it ended. */
export const whileUnderWay = Effect.fn(function* <A, E, R>(
  id: InvestigationId,
  work: (isFrictionStopping: () => boolean) => Effect.Effect<A, E, R>,
) {
  const host = yield* CurrentHost;
  return yield* Effect.acquireUseRelease(
    Effect.suspend(() => {
      if (host.stopping) return Effect.interrupt;
      const stopped = Deferred.makeUnsafe<never>();
      host.running.set(id, stopped);
      return Effect.succeed(stopped);
    }),
    (stopped) =>
      Effect.raceFirst(
        work(() => host.stopping),
        Deferred.await(stopped),
      ),
    () => Effect.sync(() => host.running.delete(id)),
  );
});
