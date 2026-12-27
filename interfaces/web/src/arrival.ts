import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

// A toast is a dialog too, but not a modal one.
const openDialog = "[role=dialog]:not([aria-modal=false])";

/**
 * Focuses the name of the page a person arrives at, so that a screen reader says where they are.
 * Choosing something within a page leaves focus where it is.
 */
export function useFocusOnArrival() {
  const router = useRouter();
  useEffect(
    () =>
      router.subscribe("onRendered", ({ pathChanged, fromLocation }) => {
        if (!pathChanged || !fromLocation || document.querySelector(openDialog)) return;
        const name = document.querySelector("h1");
        name?.setAttribute("tabindex", "-1");
        name?.focus({ preventScroll: true });
      }),
    [router],
  );
}
