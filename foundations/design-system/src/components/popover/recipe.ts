import { focusEdge } from "../../theme/focus.ts";
import { appear } from "../../theme/motion.ts";
import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const popover = defineStrictSlotRecipe({
  className: "popover",
  description: "More about something on the page, beside it, without leaving it.",
  slots: ["positioner", "popup", "title", "description"],
  base: {
    positioner: { zIndex: "popup" },
    popup: {
      layerStyle: "popover",
      display: "flex",
      flexDirection: "column",
      gap: "2",
      maxWidth: "pane",
      maxHeight: "var(--available-height)",
      overflowY: "auto",
      padding: "4",
      textStyle: "interface.14",
      _focusVisible: focusEdge,
      ...appear("fromTrigger"),
    },
    title: { margin: "0", textStyle: "label.14" },
    description: { margin: "0", color: "text.muted" },
  },
});
