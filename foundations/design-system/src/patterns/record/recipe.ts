import { focusTint, focusUnderline } from "../../theme/focus.ts";
import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const record = defineStrictSlotRecipe({
  className: "record",
  description: "Part of an experience, exactly as captured.",
  slots: [
    "root",
    "caption",
    "label",
    "origin",
    "content",
    "text",
    "long",
    "rest",
    "more",
    "closed",
    "opened",
  ],
  base: {
    // Forced colors drop the fill and show this edge instead.
    root: {
      margin: "0",
      overflow: "hidden",
      background: "surface.sunken",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "transparent",
      borderRadius: "lg",
    },
    caption: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "2",
      paddingBlockStart: "1",
      paddingInlineStart: "3",
      paddingInlineEnd: "1",
      textStyle: "label.12",
      color: "text.muted",
      "& button": { borderRadius: "sm" },
    },
    label: { color: "text.default" },
    origin: { marginInlineStart: "1", textStyle: "record.12" },
    content: { paddingBlockEnd: "2", paddingInline: "3" },
    text: {
      margin: "0",
      textStyle: "record.13",
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
    },
    long: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "1" },
    // Inline text can't be hidden until found, so it's a block while closed.
    rest: { display: "block", "&[data-open]": { display: "inline" } },
    more: {
      minHeight: "targetMin",
      padding: "0",
      textStyle: "label.12",
      color: "text.default",
      background: "transparent",
      borderStyle: "none",
      cursor: "pointer",
      _hover: { textDecorationLine: "underline" },
      _focusVisible: { ...focusUnderline, ...focusTint },
    },
    closed: { "[data-panel-open] > &": { display: "none" } },
    opened: { "button:not([data-panel-open]) > &": { display: "none" } },
  },
});
