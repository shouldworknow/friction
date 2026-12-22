import { defineSlotRecipe } from "@pandacss/dev";

import { focusEdge } from "../../theme/focus.ts";
import { appear } from "../../theme/motion.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "positioner" | "popup" | "title" | "description";

export const popover = defineSlotRecipe({
  className: "popover",
  description: "More about something on the page, beside it, without leaving it.",
  slots: ["positioner", "popup", "title", "description"],
  base: {
    // Above toasts, which sit above the page and its dialogs.
    positioner: { zIndex: "popup" },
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
      // Focused itself when it holds nothing to focus, it marks its leading edge.
      _focusVisible: focusEdge,
      ...appear("fromTrigger"),
    },
    title: { margin: "0", textStyle: "interface.14", fontWeight: "medium" },
    description: { margin: "0", color: "text.muted" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
