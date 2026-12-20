import { defineRecipe, defineSlotRecipe } from "@pandacss/dev";

import type { StrictRecipe, StrictSlotRecipe } from "../../theme/strict.ts";

export const table = defineSlotRecipe({
  className: "table",
  description: "Values to compare across rows.",
  slots: ["root", "table", "caption", "row"],
  base: {
    // Scrolls sideways rather than squeezing columns when space runs out.
    root: { overflowX: "auto" },
    table: { width: "full", borderCollapse: "collapse", textStyle: "interface.13" },
    caption: {
      captionSide: "top",
      paddingBlockEnd: "2",
      // Lines up with the cells beneath it.
      paddingInline: "3",
      textAlign: "start",
      textStyle: "interface.14",
      // After the text style, whose weight it overrides.
      fontWeight: "medium",
      color: "text.default",
    },
    // Rows are separated by lines alone, without a frame.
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
        // After the text style, whose weight it overrides.
        fontWeight: "regular",
        color: "text.muted",
        borderBlockEndWidth: "thin",
        borderBlockEndStyle: "solid",
        borderBlockEndColor: "border.default",
        whiteSpace: "nowrap",
      },
      // Names its row, in the same type as the values beside it.
      rowHeader: { fontWeight: "regular" },
      data: {},
    },
    align: { start: {}, end: { textAlign: "end" } },
    numeric: { true: { fontVariantNumeric: "tabular-nums" } },
  },
  staticCss: ["*"],
} satisfies StrictRecipe);
