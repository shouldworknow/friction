import { defineRecipe } from "@pandacss/dev";

/** Steps of the spacing scale a flow can put between its children. */
export const gaps = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16] as const;
export type Gap = (typeof gaps)[number];

const gap = Object.fromEntries(gaps.map((step) => [step, { gap: String(step) }]));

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
});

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
});

export const reading = defineRecipe({
  className: "reading",
  description: "Constrains prose to a comfortable measure.",
  base: { maxWidth: "measure", textStyle: "reading.16", overflowWrap: "break-word" },
  staticCss: ["*"],
});
