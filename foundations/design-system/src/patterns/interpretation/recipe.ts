import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

/** Sets Friction's interpretation apart, with a tint and a bar on its leading edge. */
export const interpretationFrame = {
  display: "flex",
  flexDirection: "column",
  paddingBlock: "3",
  paddingInline: "4",
  background: "interpretation.surface",
  borderInlineStartWidth: "bar",
  borderInlineStartStyle: "solid",
  borderInlineStartColor: "interpretation.edge",
  borderStartEndRadius: "lg",
  borderEndEndRadius: "lg",
} as const;

export const interpretation = defineSlotRecipe({
  className: "interpretation",
  description: "What Friction concluded, set apart from what it observed.",
  slots: ["root", "heading", "author"],
  base: {
    root: { ...interpretationFrame, gap: "2" },
    // What it's about, beneath its author in the accent.
    heading: { margin: "0", textStyle: "interface.14", fontWeight: "medium" },
    author: { display: "block", textStyle: "interface.12", color: "interpretation.text" },
  },
  variants: {
    // Not yet settled, such as a Hypothesis, with a dashed edge like a tentative badge's.
    tentative: { true: { root: { borderInlineStartStyle: "dashed" } } },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "heading" | "author">);
