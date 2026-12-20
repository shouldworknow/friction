import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

export const interpretation = defineSlotRecipe({
  className: "interpretation",
  description: "What Friction concluded, set apart from what it observed.",
  slots: ["root", "heading", "author"],
  base: {
    root: {
      display: "flex",
      flexDirection: "column",
      gap: "2",
      paddingBlock: "3",
      paddingInline: "4",
      background: "interpretation.surface",
      borderInlineStartWidth: "bar",
      borderInlineStartStyle: "solid",
      borderInlineStartColor: "interpretation.edge",
      borderStartEndRadius: "md",
      borderEndEndRadius: "md",
    },
    heading: { margin: "0", textStyle: "interface.12", color: "interpretation.text" },
    author: { fontWeight: "regular" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "heading" | "author">);
