import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const announcer = defineStrictSlotRecipe({
  className: "announcer",
  description: "Where messages for assistive technologies wait, unseen.",
  slots: ["region"],
  base: { region: { srOnly: true } },
});
