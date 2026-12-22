import { defineSlotRecipe } from "@pandacss/dev";

import { fade } from "../../theme/motion.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

export const tooltip = defineSlotRecipe({
  className: "tooltip",
  description:
    "A control's full name, such as an icon-only button's, shown while it's hovered or focused.",
  slots: ["positioner", "popup"],
  base: {
    // Above toasts, which sit above the page and its dialogs.
    positioner: { zIndex: "popup" },
    popup: {
      layerStyle: "popover",
      // A single line, rounded like a control rather than a panel.
      borderRadius: "md",
      paddingBlock: "1",
      paddingInline: "2",
      display: "flex",
      alignItems: "center",
      gap: "2",
      textStyle: "interface.12",
      whiteSpace: "nowrap",
      ...fade("fast"),
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"positioner" | "popup">);
