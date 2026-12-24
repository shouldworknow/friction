import { useSyncExternalStore } from "react";

const unchanging = () => () => undefined;

/**
 * A value only the browser knows, such as the person's platform. A server
 * can't tell, so the page renders with `onServer` at first, then with the
 * browser's value once it has loaded, without the two disagreeing.
 */
export function useClientValue<Value>(inBrowser: () => Value, onServer: Value): Value {
  return useSyncExternalStore(unchanging, inBrowser, () => onServer);
}

export const useApple = () =>
  useClientValue(() => /Mac|iPhone|iPad/.test(navigator.userAgent), false);

const tick = 15_000;
const listeners = new Set<() => void>();
let ticking: ReturnType<typeof setInterval> | undefined;

function subscribeToClock(listener: () => void) {
  listeners.add(listener);
  ticking ??= setInterval(() => {
    for (const notify of listeners) notify();
  }, tick);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearInterval(ticking);
      ticking = undefined;
    }
  };
}

// Stays the same between ticks, as a snapshot must.
const currentTick = () => Math.floor(Date.now() / tick);

/**
 * The time now, read again every quarter minute; null on a server, which
 * can't know when the page will be read.
 */
export function useNow(): Date | null {
  // Reads the time whole, since a tick would show three hours ago as "2 hours ago".
  const ticks = useSyncExternalStore(subscribeToClock, currentTick, () => null);
  return ticks === null ? null : new Date();
}
