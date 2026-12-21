import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

export const pageHeader = defineSlotRecipe({
  className: "page-header",
  description: "The top of a page's content: its name, what it holds, and what narrows it.",
  slots: ["root", "heading", "description"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "4", paddingBlockEnd: "4" },
    heading: {
      display: "flex",
      flexDirection: "column",
      gap: "1",
      // Focused only by a script, after navigation, which announces it; the
      // page around it has changed visibly.
      "& > h1:focus-visible": { outlineStyle: "none" },
    },
    description: {
      margin: "0",
      maxWidth: "measure",
      textStyle: "interface.14",
      color: "text.muted",
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "heading" | "description">);
