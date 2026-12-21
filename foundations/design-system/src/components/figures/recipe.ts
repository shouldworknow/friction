import { defineRecipe } from "@pandacss/dev";

import type { StrictRecipe } from "../../theme/strict.ts";

/** A figure: a moment, a length of time or a count, with digits that line up when compared. */
export const figure = defineRecipe({
  className: "figure",
  description: "A moment, a length of time or a count, with digits that line up.",
  base: { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" },
  staticCss: ["*"],
} satisfies StrictRecipe);
