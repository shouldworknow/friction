import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

import { focusTint, focusUnderline } from "../../theme/focus.ts";

type Slot = "root" | "list" | "item" | "link" | "glyph" | "label" | "count" | "sublist";

export const navigation = defineSlotRecipe({
  className: "navigation",
  description: "Links to the views of a place, such as an Investigation, in a sidebar.",
  slots: ["root", "list", "item", "link", "glyph", "label", "count", "sublist"],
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
      "&[aria-current=page]": {
        color: "text.default",
        background: "surface.selected",
        // Forced colors drop the fill, so an outline marks the page instead.
        _highContrast: {
          outlineWidth: "focus",
          outlineStyle: "solid",
          outlineOffset: "focus.inset",
        },
      },
    },
    glyph: { display: "flex", flexShrink: "0", width: "4" },
    label: { flex: "1", minWidth: "0" },
    count: { textStyle: "interface.13", color: "text.muted", fontVariantNumeric: "tabular-nums" },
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
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
