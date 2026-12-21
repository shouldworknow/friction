import { defineRecipe, defineSlotRecipe } from "@pandacss/dev";

import { currentItem } from "../../theme/current.ts";
import { focusLink } from "../../theme/focus.ts";
import type { StrictRecipe, StrictSlotRecipe } from "../../theme/strict.ts";

export const table = defineSlotRecipe({
  className: "table",
  description: "Values to compare across rows.",
  slots: ["root", "table", "caption", "row", "link", "sort", "sortIcon"],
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
      "&[aria-current=true]": currentItem,
      // A row that leads somewhere responds to the pointer anywhere along it.
      "&:has([data-row-link])": {
        position: "relative",
        "&:hover:not([aria-current=true])": { background: "surface.hover" },
      },
      "&:has([data-selected])": currentItem,
    },
    // Its row's name, whose click area stretches over the whole row.
    link: {
      color: "inherit",
      textDecorationLine: "none",
      _focusVisible: { ...focusLink, textDecorationLine: "underline" },
      _after: { content: '""', position: "absolute", inset: "0" },
    },
    // A column's name that sorts the rows by it.
    sort: {
      display: "inline-flex",
      alignItems: "center",
      gap: "1",
      padding: "0",
      font: "inherit",
      color: "inherit",
      background: "transparent",
      borderStyle: "none",
      cursor: "pointer",
      _hover: { color: "text.default" },
      _focusVisible: { ...focusLink, textDecorationLine: "underline" },
      "th[aria-sort] > &": { color: "text.default" },
    },
    sortIcon: { display: "flex" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "table" | "caption" | "row" | "link" | "sort" | "sortIcon">);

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
    // Holds a checkbox, which stays above a link stretched over its row.
    select: {
      true: {
        width: "0",
        paddingInlineEnd: "0",
        position: "relative",
        zIndex: "above",
        verticalAlign: "middle",
      },
    },
    align: { start: {}, end: { textAlign: "end" } },
    numeric: { true: { fontVariantNumeric: "tabular-nums" } },
  },
  staticCss: ["*"],
} satisfies StrictRecipe);
