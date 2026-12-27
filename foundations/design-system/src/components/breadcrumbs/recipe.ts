import { defineStrictSlotRecipe } from "../../theme/strict.ts";

import { focusTint, focusUnderline } from "../../theme/focus.ts";

const name = {
  "& > h1": {
    minWidth: "0",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    // Only a script focuses it, after navigation, when the page has changed visibly.
    _focusVisible: { outlineStyle: "none" },
  },
} as const;

export const breadcrumbs = defineStrictSlotRecipe({
  className: "breadcrumbs",
  description: "The page's name, and the steps down to it.",
  slots: ["root", "list", "item", "separator", "link", "last", "alone"],
  base: {
    root: { minWidth: "0" },
    list: {
      display: "flex",
      alignItems: "center",
      gap: "2",
      margin: "0",
      padding: "0",
      listStyle: "none",
      textStyle: "interface.14",
      color: "text.muted",
      whiteSpace: "nowrap",
    },
    item: {
      display: "flex",
      alignItems: "center",
      gap: "2",
      minWidth: "0",
      // Long steps give way first, then the page's name, then short steps. Each is so far from the
      // next that the next doesn't lose a fraction of a pixel, which would show an ellipsis.
      flexShrink: "1",
      "&[data-long]": { flexShrink: "1000000000000", minWidth: "16" },
    },
    last: { display: "flex", flexShrink: "1000000", minWidth: "shortened", ...name },
    separator: { flexShrink: "0", color: "text.muted" },
    link: {
      minWidth: "0",
      overflow: "hidden",
      textOverflow: "ellipsis",
      color: "text.muted",
      textDecorationLine: "none",
      _hover: { color: "text.default" },
      _focusVisible: { ...focusUnderline, ...focusTint },
    },
    alone: { display: "flex", minWidth: "0", ...name },
  },
});
