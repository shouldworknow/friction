import { defineStrictSlotRecipe } from "../../theme/strict.ts";

const interpretationFrame = {
  display: "flex",
  flexDirection: "column",
  paddingBlock: "3",
  paddingInline: "4",
  background: "interpretation.surface",
  borderInlineStartWidth: "bar",
  borderInlineStartStyle: "solid",
  borderInlineStartColor: "interpretation.edge",
  borderStartEndRadius: "lg",
  borderEndEndRadius: "lg",
} as const;

export const interpretation = defineStrictSlotRecipe({
  className: "interpretation",
  description: "What Friction concluded, set apart from what it observed.",
  slots: ["root", "heading", "author"],
  base: {
    root: { ...interpretationFrame, gap: "2" },
    author: { margin: "0", textStyle: "label.12", color: "interpretation.text" },
    heading: {
      margin: "0",
      textStyle: "heading.16",
      lineHeight: "interface",
    },
  },
  variants: {
    tentative: { true: { root: { borderInlineStartStyle: "dashed" } } },
  },
});
