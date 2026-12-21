/**
 * Fades something in as it opens and out as it closes, such as a popover or a
 * dialog. A fade suits reduced motion too, since nothing moves.
 */
export function fade(duration: "fast" | "normal") {
  return {
    transitionProperty: "opacity",
    transitionDuration: duration,
    transitionTimingFunction: "standard",
    "&[data-starting-style]": { opacity: "hidden" },
    "&[data-ending-style]": { opacity: "hidden" },
  } as const;
}
