import { Effect } from "effect";
import type { InvestigationId } from "../core/investigation.ts";

// The analysts run in this process, so it alone knows which Investigations are under way. One that
// a stopped server left without an outcome isn't here, which shows that it was interrupted.
const running = new Set<InvestigationId>();

export const isUnderWay = (id: InvestigationId) => running.has(id);

export function whileUnderWay<A, E, R>(id: InvestigationId, work: Effect.Effect<A, E, R>) {
  return Effect.acquireUseRelease(
    Effect.sync(() => running.add(id)),
    () => work,
    () => Effect.sync(() => running.delete(id)),
  );
}
