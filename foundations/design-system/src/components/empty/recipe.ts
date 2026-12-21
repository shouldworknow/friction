import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "root" | "icon" | "title" | "description" | "action";

export const empty = defineSlotRecipe({
  className: "empty",
  description: "What a view will show, while it has nothing to show yet.",
  slots: ["root", "icon", "title", "description", "action"],
  base: {
    // Centered in the view it stands in for, and quiet.
    root: {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "1",
      maxWidth: "measure",
      marginInline: "auto",
      paddingBlock: "12",
      paddingInline: "4",
      textAlign: "center",
    },
    icon: { display: "flex", marginBlockEnd: "2", color: "text.muted" },
    title: { margin: "0", textStyle: "interface.14", fontWeight: "medium", color: "text.default" },
    description: { margin: "0", textStyle: "interface.14", color: "text.muted" },
    action: { marginBlockStart: "3" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
