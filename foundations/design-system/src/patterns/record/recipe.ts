import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

export const record = defineSlotRecipe({
  className: "record",
  description: "Part of an Experience, exactly as captured.",
  slots: ["root", "caption", "label", "content"],
  base: {
    // Set into its surroundings rather than framed. Forced colors drop the
    // fill and show the transparent border instead.
    root: {
      margin: "0",
      overflow: "hidden",
      background: "surface.sunken",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "transparent",
      borderRadius: "md",
    },
    caption: {
      paddingBlockStart: "2",
      paddingInline: "3",
      textStyle: "interface.12",
      color: "text.muted",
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
