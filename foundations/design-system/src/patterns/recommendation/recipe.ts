import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";
import { interpretationFrame } from "../interpretation/recipe.ts";

type Slot = "root" | "author" | "heading" | "explanation" | "basis" | "label" | "action";

export const recommendation = defineSlotRecipe({
  className: "recommendation",
  description: "A course of action Friction suggests, with the Findings it's based on.",
  slots: ["root", "author", "heading", "explanation", "basis", "label", "action"],
  base: {
    root: { ...interpretationFrame, gap: "3" },
    // Leads its explanation, which is Reading text.
    heading: {
      display: "flex",
      flexDirection: "column",
      gap: "3",
      margin: "0",
      textStyle: "reading.16",
      fontWeight: "medium",
    },
    // Names Friction as the author, as an Interpretation's heading does.
    author: { textStyle: "interface.12", fontWeight: "regular", color: "interpretation.text" },
    explanation: { display: "flex", flexDirection: "column", gap: "2" },
    // The Findings' titles line up with the label, their fills reaching past it.
    basis: { display: "flex", flexDirection: "column", gap: "1", "& > ol": { marginInline: "-3" } },
    label: { textStyle: "interface.12", fontWeight: "medium", color: "interpretation.text" },
    action: { display: "flex", gap: "2" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
