import { useEffect } from "react";

import { matches } from "../shortcut/match.ts";
import { useKeysEverywhere } from "../shortcut/shortcuts.tsx";

// Base UI reaches the toasts with F6, which browsers use for their address bar. So F6 is
// left to the browser, and F8 hands Base UI an F6 of its own.
const reachKey = "F8";
const baseKey = "F6";

const handedToBaseUi = new WeakSet<Event>();

// Base UI listens on the window too, so only capturing F6 there keeps it from Base UI.
function leaveToBrowser(event: KeyboardEvent) {
  if (event.key === baseKey && !handedToBaseUi.has(event)) event.stopPropagation();
}

function reach(event: KeyboardEvent) {
  if (event.defaultPrevented || event.repeat || !matches(event, reachKey, false)) return;
  const handOver = new KeyboardEvent("keydown", { key: baseKey, bubbles: true, cancelable: true });
  handedToBaseUi.add(handOver);
  (document.activeElement ?? document.body).dispatchEvent(handOver);
  const toastsShown = handOver.defaultPrevented;
  if (toastsShown) event.preventDefault();
}

export function useToastKeys() {
  useKeysEverywhere("Notifications", reachKey);
  useEffect(() => {
    window.addEventListener("keydown", leaveToBrowser, { capture: true });
    window.addEventListener("keydown", reach);
    return () => {
      window.removeEventListener("keydown", leaveToBrowser, { capture: true });
      window.removeEventListener("keydown", reach);
    };
  }, []);
}
