import { focusTint, focusUnderline } from "../../theme/focus.ts";
import { defineStrictSlotRecipe } from "../../theme/strict.ts";

const row = {
  display: "flex",
  alignItems: "flex-start",
  gap: "1",
  minHeight: "targetMin",
  minWidth: "0",
  paddingBlock: "lineInTarget",
} as const;

const open = "details[open] > summary > &";
const closed = "details:not([open]) > summary > &";

export const jsonTree = defineStrictSlotRecipe({
  className: "jsonTree",
  description: "A JSON value, whose objects, arrays and long strings open and close.",
  slots: [
    "root",
    "group",
    "leaf",
    "branch",
    "trigger",
    "icon",
    "hidden",
    "name",
    "preview",
    "count",
    "value",
    "string",
    "more",
  ],
  base: {
    root: { margin: "0", padding: "0", listStyle: "none", textStyle: "record.13" },
    group: {
      margin: "0",
      paddingInlineStart: "4",
      marginInlineStart: "2",
      listStyle: "none",
      borderInlineStartWidth: "thin",
      borderInlineStartStyle: "solid",
      borderInlineStartColor: "border.default",
    },
    leaf: { ...row, paddingInlineStart: "4" },
    branch: {
      minWidth: "0",
      interpolateSize: "allow-keywords",
      "&::details-content": {
        height: "0",
        opacity: "hidden",
        // Leaves room for focus rings, which clipping would cut off.
        overflow: "clip",
        overflowClipMargin: "{spacing.1}",
        transitionProperty: "height, opacity, content-visibility",
        transitionDuration: "fast",
        transitionTimingFunction: "standard",
        transitionBehavior: "allow-discrete",
      },
      "&[open]::details-content": {
        height: "auto",
        opacity: "opaque",
        transitionDuration: "normal",
      },
    },
    trigger: {
      ...row,
      listStyle: "none",
      color: "text.default",
      cursor: "pointer",
      "&::-webkit-details-marker": { display: "none" },
      _focusVisible: { ...focusUnderline, ...focusTint },
    },
    icon: {
      display: "flex",
      flexShrink: "0",
      alignItems: "center",
      height: "line",
      color: "text.muted",
      transitionProperty: "transform",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
      [open]: { transform: "rotate(90deg)" },
    },
    hidden: { srOnly: true },
    name: { flexShrink: "0", maxWidth: "1/2", overflowWrap: "anywhere", color: "text.default" },
    preview: {
      minWidth: "0",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      color: "text.muted",
      [open]: { display: "none" },
    },
    count: { color: "text.muted", [closed]: { display: "none" } },
    value: { minWidth: "0", color: "text.default", overflowWrap: "anywhere" },
    string: {
      margin: "0",
      marginInlineStart: "2",
      paddingInlineStart: "4",
      paddingBlock: "1",
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
      borderInlineStartWidth: "thin",
      borderInlineStartStyle: "solid",
      borderInlineStartColor: "border.default",
    },
    more: {
      padding: "0",
      font: "inherit",
      color: "text.muted",
      background: "transparent",
      borderStyle: "none",
      cursor: "pointer",
      _hover: { color: "text.default", textDecorationLine: "underline" },
      _focusVisible: { ...focusUnderline, ...focusTint },
    },
  },
});
