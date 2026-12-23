import { defineSlotRecipe } from "@pandacss/dev";

import { currentItem } from "../../theme/current.ts";
import { focusTint, focusUnderline } from "../../theme/focus.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "root" | "list" | "item" | "link" | "glyph" | "label" | "count" | "spoken" | "sublist";

export const navigation = defineSlotRecipe({
  className: "navigation",
  description: "Links to the views of a place, such as an investigation, in a sidebar.",
  slots: ["root", "list", "item", "link", "glyph", "label", "count", "spoken", "sublist"],
  base: {
    root: { display: "flex", flexDirection: "column" },
    list: {
      display: "flex",
      flexDirection: "column",
      margin: "0",
      padding: "0",
      listStyle: "none",
    },
    item: { display: "flex", flexDirection: "column" },
    link: {
      display: "flex",
      alignItems: "center",
      gap: "2",
      minHeight: "8",
      paddingBlock: "1",
      paddingInline: "2",
      borderRadius: "md",
      textStyle: "interface.14",
      // After the text style, whose weight it overrides.
      fontWeight: "medium",
      color: "text.muted",
      textDecorationLine: "none",
      transitionProperty: "background-color, color",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
      _hover: { color: "text.default", background: "surface.hover" },
      _focusVisible: { ...focusUnderline, ...focusTint },
      "&[aria-current=page]": { ...currentItem, color: "text.default" },
    },
    glyph: { display: "flex", flexShrink: "0", width: "4" },
    label: { flex: "1", minWidth: "0" },
    count: { textStyle: "interface.13", color: "text.muted", fontVariantNumeric: "tabular-nums" },
    spoken: { srOnly: true },
    // A view's contents hang from a guide beneath its icon, in lighter type.
    sublist: {
      marginBlock: "1",
      marginInlineStart: "4",
      paddingInlineStart: "2",
      borderInlineStartWidth: "thin",
      borderInlineStartStyle: "solid",
      borderInlineStartColor: "border.default",
      "& a": { textStyle: "interface.13", fontWeight: "regular" },
    },
  },
  variants: {
    // In the shell's rail: an icon alone, centred, its name kept for
    // assistive technologies and shown in a tooltip, and no count or sublist.
    rail: {
      true: {
        link: { justifyContent: "center", paddingInline: "0" },
        glyph: { justifyContent: "center", textStyle: "interface.12" },
        label: { srOnly: true },
        count: { display: "none" },
        sublist: { display: "none" },
      },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
