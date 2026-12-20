import { defineRecipe } from "@pandacss/dev";

import type { StrictRecipe } from "../../theme/strict.ts";

export const badge = defineRecipe({
  className: "badge",
  description: "A short label that classifies something, such as a Regression.",
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "1",
    minHeight: "5",
    paddingInline: "2",
    borderWidth: "thin",
    borderStyle: "solid",
    borderColor: "border.default",
    borderRadius: "sm",
    textStyle: "interface.12",
    // After the text style, whose weight it overrides.
    fontWeight: "medium",
    whiteSpace: "nowrap",
    verticalAlign: "middle",
  },
  variants: {
    // Color repeats what the label and icon say; it never says it alone.
    tone: {
      neutral: { color: "text.muted" },
      interpretation: { color: "interpretation.text", borderColor: "interpretation.edge" },
      // For a Difference only, which always pairs them with its shape.
      improvement: { color: "difference.improvement" },
      regression: { color: "difference.regression" },
      inconclusive: { color: "difference.inconclusive" },
    },
    // Something not yet settled, such as a Hypothesis, has a dashed edge.
    tentative: { true: { borderStyle: "dashed" } },
    // Without a frame, for dense views such as a table, where frames pile up.
    plain: { true: { borderStyle: "none", paddingInline: "0" } },
  },
  staticCss: ["*"],
} satisfies StrictRecipe);
