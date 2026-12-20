import { defineSlotRecipe } from "@pandacss/dev";

import { focusEdge, focusUnderline } from "../../theme/focus.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot =
  | "root"
  | "skip"
  | "sidebar"
  | "column"
  | "header"
  | "menu"
  | "start"
  | "end"
  | "content"
  | "main"
  | "pane"
  | "drawer"
  | "drawerHeader";

// Lines between regions are quiet, like other edges that organize content.

export const shell = defineSlotRecipe({
  className: "shell",
  description: "The frame of a screen: a sidebar, a header and the content beneath it.",
  slots: [
    "root",
    "skip",
    "sidebar",
    "column",
    "header",
    "menu",
    "start",
    "end",
    "content",
    "main",
    "pane",
    "drawer",
    "drawerHeader",
  ],
  base: {
    root: {
      containerType: "inline-size",
      containerName: "shell",
      layerStyle: "page",
      position: "relative",
      display: "flex",
      // The window's height, which an app's shell fills.
      height: "viewport",
    },
    // Lets keyboard users pass the sidebar. Hidden until focused.
    skip: {
      srOnly: true,
      _focusVisible: {
        srOnly: false,
        layerStyle: "popover",
        position: "absolute",
        insetBlockStart: "2",
        insetInlineStart: "2",
        paddingBlock: "1",
        paddingInline: "3",
        textStyle: "interface.14",
        ...focusUnderline,
      },
    },
    // Beside the content when there's room; otherwise in a drawer.
    sidebar: {
      display: "none",
      flexDirection: "column",
      flexShrink: "0",
      width: "sidebar",
      padding: "2",
      overflowY: "auto",
      borderInlineEndWidth: "thin",
      borderInlineEndStyle: "solid",
      borderInlineEndColor: "border.default",
      _sidebarBeside: { display: "flex" },
    },
    column: { display: "flex", flexDirection: "column", flex: "1", minWidth: "0" },
    // Actions move beneath where the page sits when both don't fit.
    header: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: "3",
      rowGap: "2",
      paddingBlock: "2",
      flexShrink: "0",
      minHeight: "12",
      paddingInlineStart: "3",
      paddingInlineEnd: "3",
      borderBlockEndWidth: "thin",
      borderBlockEndStyle: "solid",
      borderBlockEndColor: "border.default",
      // Lined up with the main content beneath it.
      _sidebarBeside: { paddingInlineStart: "10" },
      _paneBeside: { paddingInlineStart: "8" },
    },
    menu: { display: "flex", _sidebarBeside: { display: "none" } },
    // Shortens before the actions wrap beneath it.
    start: { flexGrow: "1", flexBasis: "shortened", minWidth: "0" },
    end: { display: "flex", alignItems: "center", gap: "2", flexShrink: "0" },
    // One scrolling column until the pane fits beside the main content; then
    // each scrolls on its own.
    content: {
      flex: "1",
      minHeight: "0",
      overflowY: "auto",
      _paneBeside: { display: "flex", overflowY: "hidden" },
    },
    main: {
      flex: "1",
      minWidth: "0",
      paddingBlock: "8",
      paddingInline: "4",
      _sidebarBeside: { paddingInline: "10" },
      // Tighter beside the pane, so the Finding keeps a comfortable measure.
      _paneBeside: { overflowY: "auto", paddingInline: "8" },
      _focusVisible: focusEdge,
    },
    // Lined up with the main content above it, until it moves beside it.
    pane: {
      paddingBlock: "4",
      paddingInline: "4",
      _sidebarBeside: { paddingInline: "10" },
      borderBlockStartWidth: "thin",
      borderBlockStartStyle: "solid",
      borderBlockStartColor: "border.default",
      _paneBeside: {
        flexShrink: "0",
        width: "pane",
        paddingInline: "4",
        overflowY: "auto",
        borderBlockStartStyle: "none",
        borderInlineStartWidth: "thin",
        borderInlineStartStyle: "solid",
        borderInlineStartColor: "border.default",
      },
      _focusVisible: focusEdge,
    },
    drawerHeader: { display: "flex", justifyContent: "flex-end", paddingBlockEnd: "2" },
    // Flush with the window's edge, so it has no border there.
    drawer: {
      layerStyle: "modal",
      position: "fixed",
      insetBlock: "0",
      insetInlineStart: "0",
      display: "flex",
      flexDirection: "column",
      width: "sidebar",
      maxWidth: "full",
      padding: "2",
      overflowY: "auto",
      borderRadius: "none",
      borderBlockStyle: "none",
      borderInlineStartStyle: "none",
      transitionProperty: "opacity",
      transitionDuration: "normal",
      transitionTimingFunction: "standard",
      "&[data-starting-style]": { opacity: "hidden" },
      "&[data-ending-style]": { opacity: "hidden" },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
