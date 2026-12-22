import { useEffect } from "react";

import { useKeyHints } from "../shortcut/ShortcutProvider.tsx";

/*
 * Base UI reaches the toasts with F6, which browsers use to move to their
 * address bar, so F6 is left to the browser, and F8 does the same instead.
 * F8 hands Base UI an F6 of its own, which goes back where focus was when
 * pressed within the toasts.
 */

const reachKey = "F8";
const baseKey = "F6";

/** The key that reaches the toasts, as the list of shortcuts names it. */
const toastHints = [["Move to them and back", [reachKey]]] as const;

// The F6 presses F8 makes, which alone reach Base UI.
const handedOver = new WeakSet<Event>();

// Before anything else on the page sees it, keeps F6 from Base UI, and
// leaves it to the browser.
function leaveToBrowser(event: KeyboardEvent) {
  if (event.key === baseKey && !handedOver.has(event)) event.stopPropagation();
}

function reach(event: KeyboardEvent) {
  if (event.key !== reachKey || event.defaultPrevented) return;
  const handOver = new KeyboardEvent("keydown", { key: baseKey, bubbles: true, cancelable: true });
  handedOver.add(handOver);
  (document.activeElement ?? document.body).dispatchEvent(handOver);
  // Base UI took it, while toasts are shown.
  if (handOver.defaultPrevented) event.preventDefault();
}

/** F8 reaches the toasts and goes back, and F6 stays the browser's. */
export function useToastKeys() {
  useKeyHints("Notifications", toastHints);
  useEffect(() => {
    window.addEventListener("keydown", leaveToBrowser, { capture: true });
    window.addEventListener("keydown", reach);
    return () => {
      window.removeEventListener("keydown", leaveToBrowser, { capture: true });
      window.removeEventListener("keydown", reach);
    };
  }, []);
}
