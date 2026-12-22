import { defineSlotRecipe } from "@pandacss/dev";

import { focusTint, focusUnderline } from "../../theme/focus.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot =
  | "root"
  | "group"
  | "leaf"
  | "branch"
  | "trigger"
  | "icon"
  | "hidden"
  | "name"
  | "preview"
  | "count"
  | "value"
  | "string"
  | "more"
  | "text";

const row = {
  display: "flex",
  // Wrapped names and values start level with their chevron.
  alignItems: "flex-start",
  gap: "1",
  // Large enough to press, as close together as that allows.
  minHeight: "targetMin",
  minWidth: "0",
  paddingBlock: "lineInTarget",
} as const;

const open = "details[open] > summary > &";
const closed = "details:not([open]) > summary > &";

export const jsonTree = defineSlotRecipe({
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
    "text",
  ],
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
    leaf: { ...row, paddingInlineStart: "4" },
    // Its members grow into place as they fade in, and back as they're
    // hidden, as a disclosure's detail does. Browsers that can't grow to the
    // height of its contents still fade them, and those that can't animate
    // its contents at all show and hide them at once.
    branch: {
      minWidth: "0",
      interpolateSize: "allow-keywords",
      "&::details-content": {
        height: "0",
        opacity: "hidden",
        // Clipped as it grows, but not the focus rings at its edge.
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
      // The whole row shows focus, with a ring of its own in forced colors.
      _focusVisible: { ...focusUnderline, ...focusTint },
    },
    // Points at the contents: across while hidden, down once shown.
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
    // Long keys wrap, leaving room for what they name.
    name: { flexShrink: "0", maxWidth: "1/2", overflowWrap: "anywhere", color: "text.default" },
    // What a closed one holds, in brief, on one line.
    preview: {
      minWidth: "0",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      color: "text.muted",
      [open]: { display: "none" },
    },
    // How much an open one holds, as it shows beneath it.
    count: { color: "text.muted", [closed]: { display: "none" } },
    value: { minWidth: "0", color: "text.default", overflowWrap: "anywhere" },
    // A long string, decoded, set in like members.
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
    // Shows the next members of a long object or array.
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
    // Text that isn't JSON, as it is.
    text: { margin: "0", whiteSpace: "pre-wrap", overflowWrap: "anywhere" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
