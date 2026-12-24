import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const occurrences = defineStrictSlotRecipe({
  className: "occurrences",
  description: "Which of a set show something, such as the runs that show a finding, and how many.",
  slots: ["root", "squares", "count"],
  base: {
    // Set here for the squares to inherit: forced colors leave an SVG's own color alone.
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
    aligned: { true: { root: { display: "contents" } } },
  },
});
