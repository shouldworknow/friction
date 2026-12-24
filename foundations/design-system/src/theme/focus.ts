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
// The fill's color alone, so a focus bar's image can join it.
export const focusTint = { color: "focus.text", backgroundColor: "focus.background" } as const;

/**
 * A ring drawn inside an element, where the edges of a scrolling or clipping
 * container can't cut it off.
 */
export const insetRing = {
  outlineStyle: "solid",
  outlineWidth: "focus",
  outlineOffset: "focus.inset",
} as const;

// A bar is a strip of background rather than an inset shadow, which would
// curl around rounded corners: they clip its ends instead. Forced colors drop
// it, as they drop every gradient.
const bar = {
  backgroundImage: "token(gradients.focusBar)",
  backgroundRepeat: "no-repeat",
} as const;

/** Marks the leading edge of a focused region, such as a tab panel or popover. */
export const focusEdge = {
  outlineStyle: "none",
  ...bar,
  backgroundSize: "token(borderWidths.focus) 100%",
  backgroundPosition: "left",
  _highContrast: insetRing,
} as const;

/** Underlines a focused icon, as focus underlines text. */
export const focusBar = {
  ...bar,
  backgroundSize: "100% token(borderWidths.focus)",
  backgroundPosition: "bottom",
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
  focusField: { value: "inset 0 0 0 {borderWidths.thin} {colors.focus.ring}" },
});

/** The ring's color as an image, sized into a bar by what draws it. */
export const focusGradients = defineTokens.gradients({
  focusBar: { value: "linear-gradient({colors.focus.ring}, {colors.focus.ring})" },
});

/** Where a focus ring sits: outside a control, or inside a region. */
export const focusSpacing = defineTokens.spacing({
  focus: {
    offset: { value: "{borderWidths.focus}" },
    inset: { value: "calc({borderWidths.focus} * -1)" },
  },
});
