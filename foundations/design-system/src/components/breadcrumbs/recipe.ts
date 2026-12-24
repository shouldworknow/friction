import { defineStrictSlotRecipe } from "../../theme/strict.ts";

import { focusTint, focusUnderline } from "../../theme/focus.ts";

export const breadcrumbs = defineStrictSlotRecipe({
  className: "breadcrumbs",
  description: "Where a view sits, from the investigation down to the current page.",
  slots: ["root", "list", "item", "separator", "link", "last", "current"],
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
    item: { display: "flex", alignItems: "center", gap: "2", flexShrink: "1", minWidth: "0" },
    // So large that the steps above don't lose a fraction of a pixel, which would show an ellipsis.
    last: { display: "flex", flexShrink: "1000000", minWidth: "shortened" },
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
    current: {
      minWidth: "0",
      overflow: "hidden",
      textOverflow: "ellipsis",
      color: "text.default",
      fontWeight: "medium",
    },
  },
});
