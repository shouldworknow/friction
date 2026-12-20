import { defineRecipe, defineSlotRecipe } from "@pandacss/dev";

import type { StrictRecipe, StrictSlotRecipe } from "../../theme/strict.ts";

export const table = defineSlotRecipe({
  className: "table",
  description: "Values to compare across rows.",
  slots: ["root", "table", "caption", "row"],
  base: {
    // Scrolls sideways rather than squeezing columns when space runs out.
    root: {
      overflowX: "auto",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "border.default",
      borderRadius: "md",
    },
    table: { width: "full", borderCollapse: "collapse", textStyle: "interface.13" },
    caption: { srOnly: true },
    row: {
      "& + &": {
        borderBlockStartWidth: "thin",
        borderBlockStartStyle: "solid",
        borderBlockStartColor: "border.default",
      },
      "&[aria-current=true]": {
        background: "surface.selected",
        // Forced colors drop the fill, so an outline marks the row instead.
        _highContrast: {
          outlineWidth: "focus",
          outlineStyle: "solid",
          outlineOffset: "focus.inset",
        },
      },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "table" | "caption" | "row">);

export const tableCell = defineRecipe({
  className: "table-cell",
  description: "A header or value in a table.",
  base: { paddingBlock: "2", paddingInline: "3", textAlign: "start" },
  variants: {
    kind: {
      header: {
        textStyle: "interface.12",
        color: "text.muted",
        background: "surface.sunken",
        borderBlockEndWidth: "thin",
        borderBlockEndStyle: "solid",
        borderBlockEndColor: "border.default",
        whiteSpace: "nowrap",
      },
      data: {},
    },
    align: { start: {}, end: { textAlign: "end" } },
    numeric: { true: { fontVariantNumeric: "tabular-nums" } },
  },
  staticCss: ["*"],
} satisfies StrictRecipe);
