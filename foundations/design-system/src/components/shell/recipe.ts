import { defineSlotRecipe } from "@pandacss/dev";

import { focusEdge, focusTint, focusUnderline, withoutRing } from "../../theme/focus.ts";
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
  | "paneLine"
  | "drawer"
  | "drawerHeader";

// The quiet lines that set the header and pane apart from the page, like
// other edges that organize content. The sidebar's is a panel's edge.
const quietLines = {
  blockStart: {
    borderBlockStartWidth: "thin",
    borderBlockStartStyle: "solid",
    borderBlockStartColor: "border.quiet",
  },
  blockEnd: {
    borderBlockEndWidth: "thin",
    borderBlockEndStyle: "solid",
    borderBlockEndColor: "border.quiet",
  },
  inlineStart: {
    borderInlineStartWidth: "thin",
    borderInlineStartStyle: "solid",
    borderInlineStartColor: "border.quiet",
  },
} as const;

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
    "paneLine",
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
        // A single line, rounded like a control, as a tooltip is.
        borderRadius: "md",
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
      position: "relative",
      // A quiet line beneath it, from where its content starts to where it
      // ends, short of the sidebar and the window's edge.
      _after: {
        content: '""',
        position: "absolute",
        insetBlockEnd: "0",
        insetInline: "3",
        _sidebarBeside: { insetInlineStart: "10" },
        _paneBeside: { insetInlineStart: "8" },
        ...quietLines.blockEnd,
      },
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
      _paneBeside: {
        flexShrink: "0",
        width: "pane",
        paddingInline: "4",
        overflowY: "auto",
      },
      _focusVisible: focusEdge,
    },
    // A quiet line that sets the pane apart and stops short of its ends:
    // above it, then beside it. Apart from the pane, so it stays put while
    // the pane scrolls.
    paneLine: {
      flexShrink: "0",
      // In line with the pane's content, beneath the main content.
      marginInline: "4",
      _sidebarBeside: { marginInline: "10" },
      ...quietLines.blockStart,
      _paneBeside: {
        marginInline: "0",
        marginBlock: "4",
        borderBlockStartStyle: "none",
        ...quietLines.inlineStart,
      },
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

type SidebarSlot =
  | "root"
  | "header"
  | "footer"
  | "row"
  | "mark"
  | "label"
  | "name"
  | "icon"
  | "shortcut";

/** What frames a sidebar's navigation: the workspace's menu and search above, help below. */
export const sidebar = defineSlotRecipe({
  className: "sidebar",
  description: "The workspace's menu and search above a sidebar's navigation, and help below it.",
  slots: ["root", "header", "footer", "row", "mark", "label", "name", "icon", "shortcut"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "3", flex: "1" },
    header: { display: "flex", flexDirection: "column", gap: "1" },
    footer: { marginBlockStart: "auto" },
    // A button the size and shape of a navigation link, without a control's
    // edge, so the sidebar reads as one list.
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
  staticCss: ["*"],
} satisfies StrictSlotRecipe<SidebarSlot>);
