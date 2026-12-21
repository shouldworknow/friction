import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

// Forced colors drop fills but paint every border, so a transparent edge
// shows the bar there.
const edge = { borderWidth: "thin", borderStyle: "solid", borderColor: "transparent" } as const;

export const progress = defineSlotRecipe({
  className: "progress",
  description: "How much of a task is done, such as the Runs of an Investigation.",
  slots: ["root", "header", "label", "value", "track", "indicator"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "2", textStyle: "interface.13" },
    header: { display: "flex", justifyContent: "space-between", gap: "4" },
    label: { color: "text.default", fontWeight: "medium" },
    value: { color: "text.muted", fontVariantNumeric: "tabular-nums" },
    // Four pixels high inside its edge, which Base UI gives the indicator too.
    track: {
      ...edge,
      boxSizing: "content-box",
      height: "1",
      overflow: "hidden",
      borderRadius: "sm",
      background: "progress.track",
      // While how much is done isn't known, it pulses gently, and stays still
      // with reduced motion.
      "[data-indeterminate] > &": { animation: "skeleton" },
    },
    indicator: {
      // Edges above and below only, so nothing shows at none done.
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
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "header" | "label" | "value" | "track" | "indicator">);
