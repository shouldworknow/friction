import { defineRecipe } from "@pandacss/dev";

import type { StrictRecipe } from "../../theme/strict.ts";

export const icon = defineRecipe({
  className: "icon",
  description: "A Lucide icon, sized to the text beside it.",
  base: { flexShrink: "0" },
  variants: {
    size: {
      // Beside interface text, 13 to 16px.
      "16": { width: "4", height: "4", strokeWidth: "icon.16" },
      // Beside the 12px text of a badge.
      "12": { width: "3", height: "3", strokeWidth: "icon.12" },
    },
  },
  defaultVariants: { size: "16" as const },
  staticCss: ["*"],
} satisfies StrictRecipe);
