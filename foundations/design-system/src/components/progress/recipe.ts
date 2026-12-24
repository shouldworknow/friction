import { defineStrictSlotRecipe } from "../../theme/strict.ts";

// Forced colors drop the fill and show borders instead.
const edge = { borderWidth: "thin", borderStyle: "solid", borderColor: "transparent" } as const;

export const progress = defineStrictSlotRecipe({
  className: "progress",
  description: "How much of a task is done, such as the runs of an investigation.",
  slots: ["root", "header", "label", "value", "track", "indicator"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "2", textStyle: "interface.13" },
    header: { display: "flex", justifyContent: "space-between", gap: "4" },
    label: { textStyle: "label.13", color: "text.default" },
    value: { color: "text.muted", fontVariantNumeric: "tabular-nums" },
    track: {
      ...edge,
      boxSizing: "content-box",
      height: "1",
      overflow: "hidden",
      borderRadius: "sm",
      background: "progress.track",
      "[data-indeterminate] > &": { animation: "skeleton" },
    },
    indicator: {
      // Edges above and below only, since side edges would show even at none done.
      borderBlockWidth: "progress",
      borderBlockStyle: "solid",
      borderColor: "transparent",
      background: "progress.fill",
      transitionProperty: "width",
      transitionDuration: "normal",
      transitionTimingFunction: "standard",
      _indeterminate: { display: "none" },
    },
  },
});
