import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

import { focusUnderline } from "../../theme/focus.ts";

export const breadcrumbs = defineSlotRecipe({
  className: "breadcrumbs",
  description: "Where a view sits, from the Investigation down to the current page.",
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
    // Earlier steps keep their full names; the current page shortens.
    item: { display: "flex", alignItems: "center", gap: "2", flexShrink: "0", minWidth: "0" },
    last: { display: "flex", minWidth: "0" },
    separator: { color: "text.muted" },
    link: {
      color: "text.muted",
      textDecorationLine: "none",
      _hover: { color: "text.default" },
      _focusVisible: { ...focusUnderline, color: "text.default" },
    },
    current: {
      minWidth: "0",
      overflow: "hidden",
      textOverflow: "ellipsis",
      color: "text.default",
      fontWeight: "medium",
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "list" | "item" | "separator" | "link" | "last" | "current">);
