import { currentItem } from "../../theme/current.ts";
import { focusTint, focusUnderline } from "../../theme/focus.ts";
import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const citation = defineStrictSlotRecipe({
  className: "citation",
  description: "Links from a statement to the evidence that shows it, such as steps of a run.",
  slots: ["root", "piece", "link", "removed"],
  base: {
    root: { color: "text.muted" },
    removed: {
      borderRadius: "sm",
      textDecorationLine: "line-through",
      "&[aria-current=true]": currentItem,
    },
    piece: { whiteSpace: "nowrap" },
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
      "&[aria-current=true]": { ...currentItem, textDecorationColor: "currentColor" },
      _focusVisible: { ...focusUnderline, ...focusTint },
    },
  },
});
