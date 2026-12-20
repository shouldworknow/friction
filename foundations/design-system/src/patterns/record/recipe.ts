import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

export const record = defineSlotRecipe({
  className: "record",
  description: "Part of an Experience, exactly as captured.",
  slots: ["root", "caption", "label", "content"],
  base: {
    root: {
      margin: "0",
      overflow: "hidden",
      background: "surface.panel",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "border.default",
      borderRadius: "md",
    },
    caption: {
      display: "flex",
      flexWrap: "wrap",
      gap: "2",
      paddingBlock: "1",
      paddingInline: "3",
      textStyle: "interface.12",
      color: "text.muted",
      background: "surface.sunken",
      borderBlockEndWidth: "thin",
      borderBlockEndStyle: "solid",
      borderBlockEndColor: "border.default",
    },
    label: { color: "text.default" },
    content: {
      margin: "0",
      paddingBlock: "2",
      paddingInline: "3",
      textStyle: "record.13",
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "caption" | "label" | "content">);
