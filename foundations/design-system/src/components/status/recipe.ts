import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const status = defineStrictSlotRecipe({
  className: "status",
  description:
    "Where something is in its course, such as a run: waiting, under way, done or needing attention.",
  slots: ["root", "icon", "detail"],
  base: {
    root: {
      display: "inline-flex",
      alignItems: "center",
      gap: "1",
      textStyle: "interface.13",
      color: "text.default",
      whiteSpace: "nowrap",
    },
    icon: { display: "inline-flex" },
    detail: { color: "text.muted", fontVariantNumeric: "tabular-nums" },
  },
  variants: {
    kind: {
      waiting: { root: { color: "text.muted" } },
      active: { icon: { animation: "spin" } },
      done: {},
      attention: { root: { color: "warning.text" } },
    },
  },
});
