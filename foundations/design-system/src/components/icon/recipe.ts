import { defineRecipe } from "@pandacss/dev";

import type { StrictRecipe } from "../../theme/strict.ts";

export const icon = defineRecipe({
  className: "icon",
  description: "A Lucide icon, sized to the text beside it.",
  base: { flexShrink: "0", width: "4", height: "4" },
  staticCss: ["*"],
} satisfies StrictRecipe);
