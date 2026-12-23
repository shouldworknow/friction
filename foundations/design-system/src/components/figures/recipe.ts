import { focusTint, focusUnderline } from "../../theme/focus.ts";
import { defineStrictSlotRecipe } from "../../theme/strict.ts";

/** A figure: a moment, a length of time or a count, with digits that line up when compared. */
export const figure = defineStrictSlotRecipe({
  className: "figure",
  description: "A moment, a length of time or a count, with digits that line up.",
  slots: ["root", "spoken"],
  base: {
    root: {
      fontVariantNumeric: "tabular-nums",
      whiteSpace: "nowrap",
      // A relative time takes focus, to show its exact moment.
      _focusVisible: { ...focusUnderline, ...focusTint },
    },
    spoken: { srOnly: true },
  },
});
