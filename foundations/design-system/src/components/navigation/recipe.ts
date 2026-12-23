import { defineSlotRecipe } from "@pandacss/dev";

import { currentItem } from "../../theme/current.ts";
import { focusBar, focusTint, focusUnderline, withoutRing } from "../../theme/focus.ts";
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
        // A bar beneath the icon, since its underlined name is hidden.
        link: { justifyContent: "center", paddingInline: "0", _focusVisible: focusBar },
        glyph: { justifyContent: "center", textStyle: "interface.12" },
        label: { srOnly: true },
        count: { display: "none" },
        sublist: { display: "none" },
      },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);

type ButtonSlot = "row" | "mark" | "label" | "name" | "icon" | "shortcut";

/**
 * A button in a sidebar, such as the workspace's menu, search or help, the
 * size and shape of a navigation link, so the sidebar reads as one list.
 */
export const sidebarButton = defineSlotRecipe({
  className: "sidebar-button",
  description: "A button in a sidebar, such as search, the size and shape of a navigation link.",
  slots: ["row", "mark", "label", "name", "icon", "shortcut"],
  base: {
    // Without a control's edge, so the sidebar reads as one list.
    row: {
      display: "flex",
      alignItems: "center",
      gap: "2",
      width: "full",
      minHeight: "8",
      paddingBlock: "1",
      paddingInline: "2",
      borderStyle: "none",
      borderRadius: "md",
      background: "transparent",
      textStyle: "interface.14",
      // After the text style, whose weight it overrides, as in a navigation link.
      fontWeight: "medium",
      color: "text.muted",
      textAlign: "start",
      cursor: "pointer",
      transitionProperty: "background-color, color",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
      _hover: { color: "text.default", background: "surface.hover" },
      // Only the label is underlined, not the initial or the shortcut beside it.
      _focusVisible: { ...withoutRing, ...focusTint },
      "&[data-popup-open]": { color: "text.default", background: "surface.hover" },
    },
    // The workspace's initial, in place of an icon and centred on its column,
    // a little wider. Neutral, as the accent stays Friction's own. A
    // transparent border keeps its shape in forced colors, which drop the fill.
    mark: {
      display: "grid",
      placeItems: "center",
      flexShrink: "0",
      width: "5",
      height: "5",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "transparent",
      borderRadius: "sm",
      background: "surface.selected",
      color: "text.default",
      textStyle: "interface.12",
      fontWeight: "medium",
    },
    label: {
      flex: "1",
      minWidth: "0",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      "*:focus-visible > &": focusUnderline,
    },
    // The workspace's name, which reads as where a person is rather than a view.
    name: { color: "text.default" },
    icon: {
      display: "flex",
      justifyContent: "center",
      flexShrink: "0",
      width: "4",
      color: "text.muted",
    },
    shortcut: {
      display: "flex",
      marginInlineStart: "auto",
      // Hidden where there's no keyboard to press it with, such as a phone.
      "@media (hover: none)": { display: "none" },
    },
  },
  variants: {
    // In the shell's rail: an icon alone, centred, as a navigation link's,
    // with a bar beneath it on focus, since its underlined name is hidden.
    rail: {
      true: {
        row: { justifyContent: "center", paddingInline: "0", _focusVisible: focusBar },
        label: { srOnly: true },
        shortcut: { display: "none" },
      },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<ButtonSlot>);
