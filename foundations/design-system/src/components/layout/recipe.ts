import { defineRecipe } from "@pandacss/dev";

import { spacingSteps } from "../../theme/scales.ts";
import type { StrictRecipe } from "../../theme/strict.ts";

/** A step of the spacing scale between a flow's children. */
export type Gap = (typeof spacingSteps)[number];

const gap = Object.fromEntries(spacingSteps.map((step) => [step, { gap: `${step}` as const }]));

export const stack = defineRecipe({
  className: "stack",
  description: "Arranges children vertically.",
  base: { display: "flex", flexDirection: "column" },
  variants: {
    gap,
    align: {
      stretch: { alignItems: "stretch" },
      start: { alignItems: "flex-start" },
      center: { alignItems: "center" },
      end: { alignItems: "flex-end" },
    },
  },
  staticCss: ["*"],
} satisfies StrictRecipe);

export const inline = defineRecipe({
  className: "inline",
  description: "Arranges children horizontally, wrapping them in reading order.",
  base: { display: "flex", flexWrap: "wrap" },
  variants: {
    gap,
    align: {
      start: { alignItems: "flex-start" },
      center: { alignItems: "center" },
      baseline: { alignItems: "baseline" },
      end: { alignItems: "flex-end" },
    },
    justify: {
      start: { justifyContent: "flex-start" },
      end: { justifyContent: "flex-end" },
      between: { justifyContent: "space-between" },
    },
  },
  staticCss: ["*"],
} satisfies StrictRecipe);

export const reading = defineRecipe({
  className: "reading",
  description: "Constrains prose to a comfortable measure.",
  base: { maxWidth: "measure", textStyle: "reading.16", overflowWrap: "break-word" },
  staticCss: ["*"],
} satisfies StrictRecipe);
