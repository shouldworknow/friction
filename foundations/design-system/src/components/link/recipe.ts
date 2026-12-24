import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const textLink = defineStrictSlotRecipe({
  className: "text-link",
  description: "A link within text. The document styles the link itself.",
  slots: ["external", "hidden"],
  base: {
    // Follows the last word, on its line.
    external: { whiteSpace: "nowrap", "& > svg": { display: "inline", verticalAlign: "middle" } },
    hidden: { srOnly: true },
  },
});
