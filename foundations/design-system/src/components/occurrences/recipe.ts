import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

export const occurrences = defineSlotRecipe({
  className: "occurrences",
  description: "Which of a set show something, such as the runs that show a finding, and how many.",
  slots: ["root", "squares", "count"],
  base: {
    // The squares take the text color, which forced colors replace: an SVG's own color they keep.
    root: {
      display: "inline-flex",
      alignItems: "center",
      gap: "2",
      color: "text.muted",
      whiteSpace: "nowrap",
    },
    squares: { flexShrink: "0" },
    count: { fontWeight: "medium", color: "text.default" },
  },
  variants: {
    // Its squares and count become cells of the grid around it.
    aligned: { true: { root: { display: "contents" } } },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "squares" | "count">);
