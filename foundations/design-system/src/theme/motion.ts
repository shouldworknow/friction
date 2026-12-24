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

const grown = {
  transitionProperty: "opacity, transform",
  transitionDuration: "normal",
  transitionTimingFunction: "standard",
  // Barely smaller, so it reads as coming from where it opened, not as moving.
  "&[data-starting-style], &[data-ending-style]": { opacity: "hidden", transform: "scale(0.97)" },
  // It goes a little faster than it came.
  "&[data-ending-style]": { transitionDuration: "fast" },
} as const;

const origins = {
  // What opened it, which Base UI measures.
  fromTrigger: "var(--transform-origin)",
  fromCentre: "center",
  // Its top, so what's at the top, such as a launcher's field, stays still.
  fromTop: "top",
} as const;

/**
 * Fades something in as it opens over the page, growing a little, and back
 * as it closes, a little faster. A menu or popover grows from what opened it,
 * a dialog from its middle and a launcher from its top. With reduced motion,
 * every transition is instant.
 */
export function appear(from: keyof typeof origins) {
  return { ...grown, transformOrigin: origins[from] };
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
