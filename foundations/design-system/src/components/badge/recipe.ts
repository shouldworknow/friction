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
      improvement: { color: "outcome.improvement" },
      regression: { color: "outcome.regression" },
      inconclusive: { color: "outcome.inconclusive" },
    },
    // Something not yet settled, such as a Hypothesis, has a dashed edge.
    tentative: { true: { borderStyle: "dashed" } },
  },
  staticCss: ["*"],
} satisfies StrictRecipe);
