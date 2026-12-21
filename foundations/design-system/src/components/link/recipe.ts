import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

export const textLink = defineSlotRecipe({
  className: "text-link",
  description: "A link within text. The document styles the link itself.",
  slots: ["external", "hidden"],
  base: {
    // Follows the last word, without wrapping away from it.
    external: { display: "inline-flex", verticalAlign: "middle" },
    hidden: { srOnly: true },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"external" | "hidden">);
