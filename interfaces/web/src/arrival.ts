import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

/**
 * Focuses the name of the page a person arrives at, so that a screen reader says where they are.
 * Choosing something within a page leaves focus where it is.
 */
export function useFocusOnArrival() {
  const router = useRouter();
  useEffect(
    () =>
      router.subscribe("onRendered", ({ pathChanged, fromLocation }) => {
        if (!pathChanged || !fromLocation || document.querySelector("[role=dialog]")) return;
        const name = document.querySelector("h1");
        name?.setAttribute("tabindex", "-1");
        name?.focus({ preventScroll: true });
      }),
    [router],
  );
}
