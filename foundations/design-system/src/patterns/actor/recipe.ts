import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const actor = defineStrictSlotRecipe({
  className: "actor",
  description: "A person or AI agent, with its configuration where it matters.",
  slots: ["root", "name", "configuration"],
  base: {
    root: { display: "inline-flex", flexWrap: "wrap", alignItems: "center", columnGap: "2" },
    name: { fontWeight: "medium", color: "text.default" },
    configuration: { textStyle: "interface.13", color: "text.muted" },
  },
});
