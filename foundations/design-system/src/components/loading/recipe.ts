import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

export const loading = defineSlotRecipe({
  className: "loading",
  description: "Says that a view is loading, once it takes long enough to notice.",
  slots: ["root", "icon"],
  base: {
    // Centered in the view it stands in for, like an empty one.
    root: {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "2",
      paddingBlock: "12",
      paddingInline: "4",
      textStyle: "interface.14",
      color: "text.muted",
    },
    icon: { display: "flex", animation: "loading" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "icon">);
