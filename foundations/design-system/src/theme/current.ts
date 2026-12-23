import { insetRing } from "./focus.ts";

/**
 * Marks the item a person is on among others, such as the current page or
 * the evidence shown: a fill, and an outline in forced colors, which drop fills.
 */
// Its fill alone, so a focus bar's image can join it.
export const currentItem = {
  backgroundColor: "surface.selected",
  _highContrast: insetRing,
} as const;
