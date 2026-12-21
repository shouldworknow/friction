import { defineSlotRecipe } from "@pandacss/dev";

import { focusTint, focusUnderline } from "../../theme/focus.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "root" | "spoken";

/** A figure: a moment, a length of time or a count, with digits that line up when compared. */
export const figure = defineSlotRecipe({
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
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
