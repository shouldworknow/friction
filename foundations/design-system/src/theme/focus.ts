import { defineTokens } from "@pandacss/dev";

// Focus shows on the control itself instead of with a ring. Forced colors
// restore the ring, since they drop tints and colored edges.
export const withoutRing = {
  outlineStyle: "none",
  _highContrast: { outlineStyle: "solid" },
} as const;

export const focusUnderline = {
  ...withoutRing,
  textDecorationLine: "underline",
  textDecorationThickness: "{borderWidths.focus}",
  textUnderlineOffset: "4px",
} as const;

/** Tints a focused control without a fill of its own, distinct from hover. */
export const focusTint = { color: "focus.text", background: "focus.background" } as const;

/**
 * A ring drawn inside an element, where the edges of a scrolling or clipping
 * container can't cut it off.
 */
export const insetRing = {
  outlineStyle: "solid",
  outlineWidth: "focus",
  outlineOffset: "focus.inset",
} as const;

/** Marks the leading edge of a focused region, such as a tab panel. */
export const focusEdge = {
  outlineStyle: "none",
  boxShadow: "focusEdge",
  _highContrast: insetRing,
} as const;

/** Thickens a focused field's edge in slate, inside it, so the field doesn't move. */
export const focusField = {
  ...withoutRing,
  borderColor: "focus.ring",
  boxShadow: "focusField",
} as const;

export const focusLink = {
  ...withoutRing,
  textDecorationColor: "currentColor",
  textDecorationThickness: "{borderWidths.focus}",
} as const;

export const focusShadows = defineTokens.shadows({
  focusEdge: { value: "inset {borderWidths.focus} 0 {colors.focus.ring}" },
  focusField: { value: "inset 0 0 0 {borderWidths.thin} {colors.focus.ring}" },
  // Underlines a focused icon, as focus underlines text.
  focusBar: { value: "inset 0 calc({borderWidths.focus} * -1) {colors.focus.ring}" },
});

/** Where a focus ring sits: outside a control, or inside a region. */
export const focusSpacing = defineTokens.spacing({
  focus: {
    offset: { value: "{borderWidths.focus}" },
    inset: { value: "calc({borderWidths.focus} * -1)" },
  },
});
