import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "root" | "icon" | "detail";

export const status = defineSlotRecipe({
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
      // Turns once as it progresses, and stays still for anyone who prefers
      // less motion.
      active: { icon: { animation: "spin" } },
      // Neutral: being done says nothing about how it went.
      done: {},
      attention: { root: { color: "warning.text" } },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
