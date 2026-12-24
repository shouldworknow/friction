/**
 * Fades something in as it opens and out as it closes, without moving it,
 * such as a toast or a dialog's backdrop. A fade suits reduced motion too,
 * since nothing moves.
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

/**
 * Grows detail shown in place to its height as it fades in, and back as it's
 * hidden, a little faster, so what follows moves with it rather than jumping.
 * For a panel whose height Base UI measures, such as a `Collapsible`'s; its
 * spacing belongs to what's inside, since the panel shrinks to nothing.
 */
export const reveal = {
  // Clipped as it grows, but not the focus rings and shadows at its edge.
  overflow: "clip",
  overflowClipMargin: "{spacing.1}",
  height: "var(--collapsible-panel-height)",
  transitionProperty: "height, opacity",
  transitionDuration: "normal",
  transitionTimingFunction: "standard",
  "&[data-starting-style], &[data-ending-style]": { height: "0", opacity: "hidden" },
  "&[data-ending-style]": { transitionDuration: "fast" },
} as const;
