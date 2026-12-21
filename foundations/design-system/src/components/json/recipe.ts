import { defineSlotRecipe } from "@pandacss/dev";

import { focusTint, focusUnderline } from "../../theme/focus.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot =
  | "root"
  | "group"
  | "item"
  | "trigger"
  | "icon"
  | "name"
  | "preview"
  | "count"
  | "value"
  | "text";

const row = {
  display: "flex",
  alignItems: "center",
  gap: "1",
  // Large enough to press, as close together as that allows.
  minHeight: "targetMin",
  minWidth: "0",
} as const;

export const jsonTree = defineSlotRecipe({
  className: "jsonTree",
  description: "A JSON value as written, whose objects and arrays open and close.",
  slots: ["root", "group", "item", "trigger", "icon", "name", "preview", "count", "value", "text"],
  base: {
    root: { margin: "0", padding: "0", listStyle: "none", textStyle: "record.13" },
    // What an object or array holds, set in along a guide.
    group: {
      margin: "0",
      paddingInlineStart: "4",
      marginInlineStart: "2",
      listStyle: "none",
      borderInlineStartWidth: "thin",
      borderInlineStartStyle: "solid",
      borderInlineStartColor: "border.default",
    },
    // A value without contents lines up with the names past the chevrons.
    item: { "&:not(:has(> button))": { ...row, paddingInlineStart: "4" } },
    trigger: {
      ...row,
      width: "full",
      padding: "0",
      font: "inherit",
      color: "text.default",
      textAlign: "start",
      background: "transparent",
      borderStyle: "none",
      cursor: "pointer",
      // Its name shows focus, with a ring of its own in forced colors.
      _focusVisible: { outlineStyle: "none" },
    },
    // Points at the contents: across while hidden, down once shown.
    icon: {
      display: "flex",
      flexShrink: "0",
      color: "text.muted",
      transitionProperty: "transform",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
      "[data-panel-open] > &": { transform: "rotate(90deg)" },
    },
    name: {
      flexShrink: "0",
      color: "text.default",
      "button:focus-visible > &": { ...focusUnderline, ...focusTint },
    },
    // What a closed object or array holds, in brief, on one line.
    preview: {
      minWidth: "0",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      color: "text.muted",
      "[data-panel-open] > &": { display: "none" },
    },
    // How many members an open one has, as they show beneath it.
    count: { color: "text.muted", "button:not([data-panel-open]) > &": { display: "none" } },
    value: { minWidth: "0", color: "text.default", overflowWrap: "anywhere" },
    // Text that isn't JSON, as it is.
    text: { margin: "0", whiteSpace: "pre-wrap", overflowWrap: "anywhere" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
