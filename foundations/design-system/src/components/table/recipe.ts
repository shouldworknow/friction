import { defineRecipe, defineSlotRecipe } from "@pandacss/dev";

import { currentItem } from "../../theme/current.ts";
import { focusEdge, focusLink, focusTint, focusUnderline } from "../../theme/focus.ts";
import type { StrictRecipe, StrictSlotRecipe } from "../../theme/strict.ts";

export const table = defineSlotRecipe({
  className: "table",
  description: "Values to compare across rows.",
  slots: [
    "root",
    "table",
    "caption",
    "row",
    "link",
    "sort",
    "sortIcon",
    "select",
    "status",
    "placeholder",
  ],
  base: {
    // Scrolls sideways rather than squeezing columns when space runs out.
    // Focused, to scroll it, it marks its leading edge.
    root: { overflowX: "auto", _focusVisible: focusEdge },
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
      // Moving through the rows from the keyboard, the row focus is on stands
      // out, in focus's own tint rather than the pointer's.
      "&:has(:focus-visible):not(thead > *, [aria-current=true], :has([data-row-selected]))": {
        background: "focus.background",
      },
      // A row that leads somewhere responds to the pointer anywhere along it.
      "&:has([data-row-link])": {
        position: "relative",
        "&:hover:not([aria-current=true])": { background: "surface.hover" },
        // Other controls in the row stay above its link, so they still respond.
        "& :is(a, button, input, select, textarea, [tabindex]):not([data-row-link])": {
          position: "relative",
          zIndex: "above",
        },
      },
      "&:has([data-row-selected])": currentItem,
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
      // Large enough to press, without making the header taller.
      minHeight: "6",
      marginBlock: "-1",
      padding: "0",
      font: "inherit",
      color: "inherit",
      background: "transparent",
      borderStyle: "none",
      cursor: "pointer",
      _hover: { color: "text.default" },
      _focusVisible: { ...focusUnderline, ...focusTint },
      "th[aria-sort] > &": { color: "text.default" },
    },
    // Which way the rows are sorted. A column that could sort them shows
    // that it can while hovered or focused.
    sortIcon: {
      display: "flex",
      "th:not([aria-sort]) button:not(:hover, :focus-visible) > &": { visibility: "hidden" },
    },
    // The whole cell selects its row, so a press beside the box doesn't
    // follow the row's link.
    select: {
      display: "flex",
      alignItems: "center",
      paddingBlock: "2",
      paddingInlineStart: "3",
      paddingInlineEnd: "1",
      cursor: "pointer",
      // Without words beside it, the box shows focus itself.
      "& > [role=checkbox]:focus-visible": { outlineStyle: "solid" },
    },
    status: { srOnly: true },
    // A value of a line's height, of different lengths as real ones are.
    placeholder: {
      display: "block",
      height: "3",
      marginBlock: "1",
      width: "2/3",
      borderRadius: "sm",
      background: "surface.placeholder",
      // Forced colors drop the fill and show the transparent edge instead.
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "transparent",
      animation: "skeleton",
      "tr:nth-of-type(3n + 2) > td > &": { width: "1/2" },
      "tr:nth-of-type(3n + 3) > td > &": { width: "3/4" },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<
  | "root"
  | "table"
  | "caption"
  | "row"
  | "link"
  | "sort"
  | "sortIcon"
  | "select"
  | "status"
  | "placeholder"
>);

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
    // Holds a checkbox and the label around it, which stay above a link
    // stretched over the row.
    select: {
      true: { width: "0", padding: "0", position: "relative", zIndex: "above" },
    },
    align: { start: {}, end: { textAlign: "end" } },
    numeric: { true: { fontVariantNumeric: "tabular-nums" } },
  },
  staticCss: ["*"],
} satisfies StrictRecipe);
