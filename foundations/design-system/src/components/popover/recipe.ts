import { defineSlotRecipe } from "@pandacss/dev";

import { fade } from "../../theme/motion.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "popup" | "title" | "description";

export const popover = defineSlotRecipe({
  className: "popover",
  description: "More about something on the page, beside it, without leaving it.",
  slots: ["popup", "title", "description"],
  base: {
    popup: {
      layerStyle: "popover",
      display: "flex",
      flexDirection: "column",
      gap: "2",
      // About a short paragraph wide.
      maxWidth: "pane",
      maxHeight: "var(--available-height)",
      overflowY: "auto",
      padding: "4",
      textStyle: "interface.14",
      outlineStyle: "none",
      ...fade("fast"),
    },
    title: { margin: "0", textStyle: "interface.14", fontWeight: "medium" },
    description: { margin: "0", color: "text.muted" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
