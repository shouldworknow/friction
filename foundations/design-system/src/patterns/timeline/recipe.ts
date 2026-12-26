import { currentItem } from "../../theme/current.ts";
import { focusEdge, insetRing } from "../../theme/focus.ts";
import { defineStrictSlotRecipe } from "../../theme/strict.ts";

const line = {
  content: '""',
  borderInlineStartWidth: "thin",
  borderInlineStartStyle: "solid",
  borderInlineStartColor: "border.default",
} as const;

export const timeline = defineStrictSlotRecipe({
  className: "timeline",
  description: "What happened, in order, along a line.",
  slots: ["root", "item", "rail", "icon", "dot", "body", "content", "name", "at"],
  base: {
    root: {
      display: "flex",
      flexDirection: "column",
      margin: "0",
      padding: "0",
      listStyle: "none",
      textStyle: "interface.14",
    },
    item: { display: "flex", gap: "2" },
    // The line is drawn in pieces, above and below what sits on it.
    rail: {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      flexShrink: "0",
      width: "6",
      _before: line,
      _after: { ...line, flex: "1" },
      "li:first-child > &": { _before: { visibility: "hidden" } },
      "li:last-child > &": { _after: { visibility: "hidden" } },
    },
    icon: { display: "flex", alignItems: "center", height: "line", marginBlock: "1" },
    // Forced colors drop its fill but paint its edge.
    dot: {
      width: "timelineDot",
      height: "timelineDot",
      marginBlock: "1",
      borderRadius: "full",
      background: "border.strong",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "border.strong",
      "&[data-attention]": { background: "warning.text", borderColor: "warning.text" },
    },
    body: {
      flex: "1",
      minWidth: "0",
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr) auto",
      columnGap: "6",
      paddingInline: "3",
      borderRadius: "md",
      color: "inherit",
      textDecorationLine: "none",
      "&[aria-current=true]": currentItem,
      // Its fill alone, so the focus bar's image can join it.
      "&:is(a):hover:not([aria-current=true])": { backgroundColor: "surface.hover" },
      _focusVisible: {
        ...focusEdge,
        "&:not([aria-current=true])": { backgroundColor: "focus.background" },
        // Outside, to stand out from the outline of the current one.
        _highContrast: { ...insetRing, outlineOffset: "focus.offset" },
      },
    },
    content: { maxWidth: "measure", overflowWrap: "anywhere" },
    name: { fontWeight: "medium", color: "text.default" },
    at: {
      textStyle: "interface.13",
      color: "text.muted",
      fontVariantNumeric: "tabular-nums",
      whiteSpace: "nowrap",
    },
  },
  variants: {
    kind: {
      message: {
        rail: { _before: { height: "2" } },
        body: { alignItems: "baseline", paddingBlock: "3" },
        content: {
          display: "flex",
          flexDirection: "column",
          gap: "1",
          color: "text.muted",
          whiteSpace: "pre-line",
        },
      },
      entry: {
        rail: { _before: { flex: "1" } },
        body: { alignItems: "center", paddingBlock: "2" },
      },
    },
  },
});
