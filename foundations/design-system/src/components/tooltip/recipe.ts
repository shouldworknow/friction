import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

export const tooltip = defineSlotRecipe({
  className: "tooltip",
  description:
    "A control's full name, such as an icon-only button's, shown while it's hovered or focused.",
  slots: ["popup"],
  base: {
    popup: {
      layerStyle: "popover",
      paddingBlock: "1",
      paddingInline: "2",
      textStyle: "interface.12",
      whiteSpace: "nowrap",
      transitionProperty: "opacity",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
      "&[data-starting-style]": { opacity: "hidden" },
      "&[data-ending-style]": { opacity: "hidden" },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"popup">);
