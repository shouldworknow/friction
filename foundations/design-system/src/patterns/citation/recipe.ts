import { defineSlotRecipe } from "@pandacss/dev";

import { currentItem } from "../../theme/current.ts";
import { focusTint, focusUnderline } from "../../theme/focus.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

/** Evidence cited in parentheses, as in writing, at the size of the text it follows. */
export const citation = defineSlotRecipe({
  className: "citation",
  description: "Links from a statement to the evidence that shows it, such as steps of a run.",
  slots: ["root", "piece", "link"],
  base: {
    // Its parentheses and commas quieter than the evidence they hold.
    root: { color: "text.muted" },
    // A piece with the parenthesis or comma beside it, which lines never break within.
    piece: { whiteSpace: "nowrap" },
    // A link, quieter than the words it follows until hovered.
    link: {
      borderRadius: "sm",
      color: "link.text",
      textDecorationLine: "underline",
      textDecorationColor: "link.underline",
      textUnderlineOffset: "3px",
      transitionProperty: "background-color, text-decoration-color",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
      _hover: { textDecorationColor: "currentColor" },
      // The evidence shown beside the statement.
      "&[aria-current=true]": { ...currentItem, textDecorationColor: "currentColor" },
      _focusVisible: { ...focusUnderline, ...focusTint },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "piece" | "link">);
