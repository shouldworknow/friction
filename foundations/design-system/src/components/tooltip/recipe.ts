import { fade } from "../../theme/motion.ts";
import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const tooltip = defineStrictSlotRecipe({
  className: "tooltip",
  description:
    "A control's full name, such as an icon-only button's, shown while it's hovered or focused.",
  slots: ["positioner", "popup"],
  base: {
    positioner: { zIndex: "popup" },
    popup: {
      layerStyle: "popover",
      borderRadius: "md",
      paddingBlock: "1",
      paddingInline: "2",
      display: "flex",
      alignItems: "center",
      gap: "2",
      textStyle: "label.12",
      whiteSpace: "nowrap",
      ...fade("fast"),
    },
  },
});
