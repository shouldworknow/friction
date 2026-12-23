import { defineStrictSlotRecipe } from "../../theme/strict.ts";

/** Sets Friction's interpretation apart, with a tint and a bar on its leading edge. */
export const interpretationFrame = {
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
    // Its author in the accent, then what it's about, set apart from the
    // writing that follows by weight rather than size.
    author: { margin: "0", textStyle: "label.12", color: "interpretation.text" },
    heading: {
      margin: "0",
      textStyle: "heading.16",
      lineHeight: "interface",
    },
  },
  variants: {
    // Not yet settled, such as a hypothesis, with a dashed edge like a tentative badge's.
    tentative: { true: { root: { borderInlineStartStyle: "dashed" } } },
  },
});
