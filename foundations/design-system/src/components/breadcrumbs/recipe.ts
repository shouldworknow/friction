import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

import { focusTint, focusUnderline } from "../../theme/focus.ts";

export const breadcrumbs = defineSlotRecipe({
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
    // When space runs out the current page shortens first, down to a
    // readable length, and then the steps above it. Its shrink weight is large
    // enough that the steps above don't lose even a fraction of a pixel, which
    // would show an ellipsis, until it reaches that length.
    item: { display: "flex", alignItems: "center", gap: "2", flexShrink: "1", minWidth: "0" },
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
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "list" | "item" | "separator" | "link" | "last" | "current">);
