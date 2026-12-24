import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const pageHeader = defineStrictSlotRecipe({
  className: "page-header",
  description: "The top of a page's content: its name, what it holds, and what narrows it.",
  slots: ["root", "heading", "description"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "4", paddingBlockEnd: "4" },
    heading: {
      display: "flex",
      flexDirection: "column",
      gap: "1",
      // Only a script focuses it, after navigation, when the page has changed visibly.
      "& > h1:focus-visible": { outlineStyle: "none" },
    },
    description: {
      margin: "0",
      maxWidth: "measure",
      textStyle: "interface.14",
      color: "text.muted",
    },
  },
});
