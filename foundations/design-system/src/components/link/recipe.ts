import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const textLink = defineStrictSlotRecipe({
  className: "text-link",
  description: "A link within text. The document styles the link itself.",
  slots: ["external", "hidden"],
  base: {
    external: { whiteSpace: "nowrap", "& > svg": { display: "inline", verticalAlign: "middle" } },
    hidden: { srOnly: true },
  },
});
