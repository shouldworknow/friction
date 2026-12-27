import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const beforeAfter = defineStrictSlotRecipe({
  className: "before-after",
  description: "How often something happened before a change, and how often after it.",
  slots: ["root", "side", "count", "spoken"],
  base: {
    root: {
      display: "inline-flex",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: "2",
      color: "text.muted",
      textStyle: "interface.14",
      fontVariantNumeric: "tabular-nums",
    },
    side: { whiteSpace: "nowrap" },
    count: { fontWeight: "medium", color: "text.default" },
    spoken: { srOnly: true },
  },
});
