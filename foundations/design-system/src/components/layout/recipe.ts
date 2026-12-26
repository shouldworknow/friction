import { spacingSteps } from "../../theme/scales.ts";
import { defineStrictRecipe } from "../../theme/strict.ts";

/** A step of the spacing scale between a flow's children. */
export type Gap = (typeof spacingSteps)[number];

const gap = Object.fromEntries(spacingSteps.map((step) => [step, { gap: `${step}` as const }]));

export const stack = defineStrictRecipe({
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
});

export const inline = defineStrictRecipe({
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
});

export const column = defineStrictRecipe({
  className: "column",
  description: "Centers a page's one form.",
  base: { width: "full", maxWidth: "form", marginInline: "auto" },
});

export const reading = defineStrictRecipe({
  className: "reading",
  description: "Constrains prose to a comfortable measure.",
  base: { maxWidth: "measure", textStyle: "reading.16", overflowWrap: "break-word" },
});
