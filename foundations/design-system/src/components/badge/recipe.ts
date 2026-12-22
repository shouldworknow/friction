import { defineRecipe } from "@pandacss/dev";

import type { StrictRecipe } from "../../theme/strict.ts";

export const badge = defineRecipe({
  className: "badge",
  description: "A short label that classifies something, such as an Actor's kind.",
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "1",
    minHeight: "5",
    paddingInline: "2",
    borderWidth: "thin",
    borderStyle: "solid",
    // Clear, so a tentative badge's dashes take no extra room, and forced
    // colors still draw an edge.
    borderColor: "transparent",
    borderRadius: "sm",
    textStyle: "interface.12",
    // After the text style, whose weight it overrides.
    fontWeight: "medium",
    whiteSpace: "nowrap",
    verticalAlign: "middle",
  },
  variants: {
    // Tinted with its tone's surface. Color repeats what the label and icon
    // say; it never says it alone.
    tone: {
      neutral: { color: "text.muted", background: "surface.sunken" },
      success: { color: "success.text", background: "success.surface" },
      warning: { color: "warning.text", background: "warning.surface" },
      error: { color: "error.text", background: "error.surface" },
      interpretation: { color: "interpretation.text", background: "interpretation.surface" },
      // Always with an icon, whose shape says which way.
      better: { color: "change.better", background: "changeSurface.better" },
      worse: { color: "change.worse", background: "changeSurface.worse" },
    },
    // Something not yet settled, such as a Hypothesis, has a dashed edge.
    tentative: { true: { borderStyle: "dashed", borderColor: "currentColor" } },
    // Without its tint, for dense views such as a table, where tints pile up.
    plain: { true: { background: "transparent", borderStyle: "none", paddingInline: "0" } },
  },
  staticCss: ["*"],
} satisfies StrictRecipe);
