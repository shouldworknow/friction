import { defineRecipe } from "@pandacss/dev";

import type { StrictRecipe } from "../../theme/strict.ts";

export const heading = defineRecipe({
  className: "heading",
  description: "A heading, sized independently of its level.",
  base: { color: "text.default" },
  variants: {
    // Text styles come first, so the weight overrides theirs.
    size: {
      25: { textStyle: "reading.25" },
      20: { textStyle: "reading.20" },
      16: { textStyle: "reading.16", fontWeight: "medium" },
      14: { textStyle: "interface.14", fontWeight: "medium" },
    },
  },
  staticCss: ["*"],
} satisfies StrictRecipe);

export const text = defineRecipe({
  className: "text",
  description: "Gives a run of copy a role. Everything else comes from its surroundings.",
  base: {},
  variants: {
    variant: {
      supporting: { color: "text.muted" },
      caption: { textStyle: "interface.13", color: "text.muted" },
      emphasis: { fontWeight: "medium", color: "text.default" },
      record: { textStyle: "record.13" },
    },
    // Figures that line up, for counts, durations and anything compared.
    numeric: { true: { fontVariantNumeric: "tabular-nums" } },
  },
  staticCss: ["*"],
} satisfies StrictRecipe);
