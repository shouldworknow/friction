import { currentItem } from "../../theme/current.ts";
import { focusEdge, focusField, focusLink, focusTint, focusUnderline } from "../../theme/focus.ts";
import { defineStrictRecipe, defineStrictSlotRecipe } from "../../theme/strict.ts";

export const table = defineStrictSlotRecipe({
  className: "table",
  description: "Values to compare across rows.",
  slots: [
    "root",
    "choices",
    "search",
    "searchInput",
    "rowLabel",
    "table",
    "caption",
    "captionHidden",
    "row",
    "link",
    "sort",
    "sortIcon",
    "select",
    "status",
    "placeholder",
  ],
  base: {
    root: { overflowX: "auto", _focusVisible: focusEdge },
    choices: {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      overflow: "hidden",
      // Its column names stay above its rows, not above what covers the page.
      isolation: "isolate",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "border.control",
      borderRadius: "md",
      background: "surface.panel",
      "&:has([type=search]:focus-visible, > [role=region]:focus-visible)": {
        ...focusField,
        // The column names would cover the edge that the frame itself draws inside.
        _after: {
          content: '""',
          position: "absolute",
          inset: "0",
          zIndex: "pinned",
          borderRadius: "sm",
          boxShadow: "focusField",
          pointerEvents: "none",
        },
      },
    },
    search: {
      display: "flex",
      alignItems: "center",
      gap: "2",
      minHeight: "10",
      paddingInline: "3",
      color: "text.muted",
      borderBlockEndWidth: "thin",
      borderBlockEndStyle: "solid",
      borderBlockEndColor: "border.default",
    },
    searchInput: {
      flex: "1",
      minWidth: "0",
      alignSelf: "stretch",
      padding: "0",
      textStyle: "interface.14",
      color: "text.default",
      background: "transparent",
      borderStyle: "none",
      // The frame shows focus.
      outlineStyle: "none",
      _placeholder: { color: "text.muted" },
    },
    rowLabel: {
      display: "inline-block",
      minWidth: "rowLabel",
      paddingInlineEnd: "2",
      color: "text.muted",
    },
    table: { width: "full", borderCollapse: "collapse", textStyle: "interface.13" },
    caption: {
      captionSide: "top",
      paddingBlockEnd: "2",
      paddingInline: "3",
      textAlign: "start",
      textStyle: "label.14",
      color: "text.default",
    },
    captionHidden: { srOnly: true },
    row: {
      "& + &": {
        borderBlockStartWidth: "thin",
        borderBlockStartStyle: "solid",
        borderBlockStartColor: "border.default",
      },
      "&[aria-current=true]": currentItem,
      "&:has(:focus-visible):not(thead > *, [aria-current=true], :has([data-row-selected]))": {
        background: "focus.background",
      },
      "&:has([data-row-link])": {
        position: "relative",
        "&:hover:not([aria-current=true])": { background: "surface.hover" },
        // The row's link covers the whole row, so other controls need to sit above it.
        "& :is(a, button, input, select, textarea, [tabindex]):not([data-row-link])": {
          position: "relative",
          zIndex: "above",
        },
      },
      "&:has([data-row-selected])": currentItem,
    },
    link: {
      color: "inherit",
      textDecorationLine: "none",
      _focusVisible: { ...focusLink, textDecorationLine: "underline" },
      _after: { content: '""', position: "absolute", inset: "0" },
    },
    sort: {
      display: "inline-flex",
      alignItems: "center",
      gap: "1",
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
    sortIcon: {
      display: "flex",
      "th:not([aria-sort]) button:not(:hover, :focus-visible) > &": { visibility: "hidden" },
    },
    // A press beside the box would otherwise follow the row's link.
    select: {
      display: "flex",
      alignItems: "center",
      paddingBlock: "2",
      paddingInlineStart: "3",
      paddingInlineEnd: "1",
      cursor: "pointer",
      "& > [role=checkbox]:focus-visible": { outlineStyle: "solid" },
    },
    status: { srOnly: true },
    placeholder: {
      display: "block",
      height: "3",
      marginBlock: "1",
      width: "2/3",
      borderRadius: "sm",
      background: "surface.loading",
      // Forced colors drop the fill and show this edge instead.
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "transparent",
      animation: "skeleton",
      "tr:nth-of-type(3n + 2) > td > &": { width: "1/2" },
      "tr:nth-of-type(3n + 3) > td > &": { width: "3/4" },
    },
  },
  variants: {
    flush: { true: { root: { marginInline: "-3" } } },
    chosenFrom: {
      true: {
        // Focus scrolls clear of the column names.
        root: {
          height: "tableChoices",
          overflowY: "auto",
          scrollPaddingBlockStart: "10",
          // The frame shows focus instead, because the column names would cover this edge.
          _focusVisible: { backgroundImage: "none", _highContrast: { outlineStyle: "none" } },
        },
        table: {
          // A press anywhere along a row chooses it.
          "& tbody tr": { position: "relative" },
          "& tbody label": { _after: { content: '""', position: "absolute", inset: "0" } },
        },
        // Its boxes say what's chosen. Filling most rows would only make them harder to read.
        row: {
          "&:has([data-row-selected])": {
            backgroundColor: "transparent",
            _highContrast: { outlineStyle: "none" },
          },
          "&:hover:not(thead > *)": { backgroundColor: "surface.hover" },
        },
      },
    },
  },
});

const header = { textStyle: "interface.12", color: "text.muted", whiteSpace: "nowrap" } as const;
const headerLine = {
  borderBlockEndWidth: "thin",
  borderBlockEndStyle: "solid",
  borderBlockEndColor: "border.default",
} as const;

export const tableCell = defineStrictRecipe({
  className: "table-cell",
  description: "A header or value in a table.",
  base: { paddingBlock: "2", paddingInline: "3", textAlign: "start" },
  variants: {
    kind: {
      header: { ...header, ...headerLine },
      // Stays in view as rows scroll. A collapsed border would scroll away with them.
      pinnedHeader: {
        ...header,
        position: "sticky",
        insetBlockStart: "0",
        zIndex: "pinned",
        background: "surface.panel",
        _after: {
          content: '""',
          position: "absolute",
          insetInline: "0",
          insetBlockEnd: "0",
          ...headerLine,
        },
      },
      rowHeader: { fontWeight: "regular" },
      data: {},
    },
    select: {
      box: { width: "0", padding: "0" },
      // Above the link stretched over its row.
      boxAboveLink: { width: "0", padding: "0", position: "relative", zIndex: "above" },
    },
    align: { start: {}, end: { textAlign: "end" } },
    numeric: { true: { fontVariantNumeric: "tabular-nums" } },
  },
});
