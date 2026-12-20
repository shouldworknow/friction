import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

export const observationList = defineSlotRecipe({
  className: "observationList",
  description: "What was observed, each statement citing the Evidence that shows it.",
  slots: ["root", "item"],
  base: {
    root: { display: "flex", flexDirection: "column", margin: "0", padding: "0" },
    // Plain, as observed: no accent, which marks Friction's interpretation.
    item: {
      listStyle: "none",
      paddingBlock: "2",
      textStyle: "interface.14",
      color: "text.default",
      "& + &": {
        borderBlockStartWidth: "thin",
        borderBlockStartStyle: "solid",
        borderBlockStartColor: "border.default",
      },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "item">);
