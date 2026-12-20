import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

export const tooltip = defineSlotRecipe({
  className: "tooltip",
  description: "The name of an icon-only control, shown while it's hovered or focused.",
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
