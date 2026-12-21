import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

export const announcer = defineSlotRecipe({
  className: "announcer",
  description: "Where messages for assistive technologies wait, unseen.",
  slots: ["region"],
  base: { region: { srOnly: true } },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"region">);
