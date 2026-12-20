import { defineTokens } from "@pandacss/dev";

// Focus shows on the control itself instead of with a ring. Forced colors
// restore the ring, since they drop tints and colored edges.
const withoutRing = { outlineStyle: "none", _highContrast: { outlineStyle: "solid" } } as const;

/** Underlines a focused label. */
export const focusUnderline = {
  ...withoutRing,
  textDecorationLine: "underline",
  textDecorationThickness: "{borderWidths.focus}",
  textUnderlineOffset: "4px",
} as const;

/** Tints a focused control without a fill of its own, distinct from hover. */
export const focusTint = { color: "focus.text", background: "focus.background" } as const;

/** Marks the leading edge of a focused region, such as a tab panel. */
export const focusEdge = { ...withoutRing, boxShadow: "focusEdge" } as const;

/** Thickens a focused link's underline. */
export const focusLink = {
  ...withoutRing,
  textDecorationColor: "currentColor",
  textDecorationThickness: "{borderWidths.focus}",
} as const;

/** The shadow that draws the focus edge. */
export const focusShadows = defineTokens.shadows({
  focusEdge: { value: "inset 2px 0 {colors.focus.ring}" },
});
