import { defineStrictRecipe } from "../../theme/strict.ts";

export const badge = defineStrictRecipe({
  className: "badge",
  description: "A short label that classifies something, such as an actor's kind.",
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "1",
    minHeight: "5",
    paddingInline: "2",
    borderWidth: "thin",
    borderStyle: "solid",
    // Transparent, so forced colors still draw an edge.
    borderColor: "transparent",
    borderRadius: "sm",
    textStyle: "label.12",
    whiteSpace: "nowrap",
    verticalAlign: "middle",
  },
  variants: {
    tone: {
      neutral: { color: "text.muted", background: "surface.sunken" },
      success: { color: "success.text", background: "success.surface" },
      warning: { color: "warning.text", background: "warning.surface" },
      error: { color: "error.text", background: "error.surface" },
      interpretation: { color: "interpretation.text", background: "interpretation.surface" },
      better: { color: "change.better", background: "changeSurface.better" },
      worse: { color: "change.worse", background: "changeSurface.worse" },
    },
    tentative: { true: { borderStyle: "dashed", borderColor: "currentColor" } },
    plain: { true: { background: "transparent", borderStyle: "none", paddingInline: "0" } },
  },
});
