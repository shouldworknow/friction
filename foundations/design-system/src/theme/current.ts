import { insetRing } from "./focus.ts";

/**
 * Marks the item a person is on among others, such as the current page or
 * the evidence shown: a fill, and an outline in forced colors, which drop fills.
 */
export const currentItem = { background: "surface.selected", _highContrast: insetRing } as const;
