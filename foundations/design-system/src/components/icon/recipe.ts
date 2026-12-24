import { defineStrictRecipe } from "../../theme/strict.ts";

export const icon = defineStrictRecipe({
  className: "icon",
  description: "A Lucide icon, sized to the text beside it.",
  base: { flexShrink: "0" },
  variants: {
    size: {
      "16": { width: "4", height: "4", strokeWidth: "icon.16" },
      "12": { width: "3", height: "3", strokeWidth: "icon.12" },
    },
  },
  defaultVariants: { size: "16" as const },
});
