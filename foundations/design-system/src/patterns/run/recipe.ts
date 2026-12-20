import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "root" | "icon" | "detail";

export const runStatus = defineSlotRecipe({
  className: "runStatus",
  description: "Where a Run is: waiting, running, finished or interrupted.",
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
    status: {
      waiting: { root: { color: "text.muted" } },
      // Turns once with each Step, and stays still for anyone who prefers
      // less motion.
      running: { icon: { animation: "spin" } },
      // Neutral: finishing says nothing about whether the Actor reached its Goal.
      finished: {},
      interrupted: { root: { color: "warning.text" } },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
