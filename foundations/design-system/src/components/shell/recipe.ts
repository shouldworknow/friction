import { defineSlotRecipe } from "@pandacss/dev";

import { focusEdge, focusUnderline } from "../../theme/focus.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot =
  | "root"
  | "skip"
  | "sidebar"
  | "column"
  | "header"
  | "start"
  | "end"
  | "content"
  | "main"
  | "pane"
  | "paneLine"
  | "paneContent";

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
    "start",
    "end",
    "content",
    "main",
    "pane",
    "paneLine",
    "paneContent",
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
    // Beside the content, narrowed to a rail of its icons where it doesn't
    // fit; the shell reads which from its variable, as the room changes.
    sidebar: {
      "--shell-rail": "1",
      display: "flex",
      flexDirection: "column",
      flexShrink: "0",
      width: "rail",
      padding: "2",
      overflow: "hidden",
      borderInlineEndWidth: "thin",
      borderInlineEndStyle: "solid",
      borderInlineEndColor: "border.default",
      _sidebarBeside: { "--shell-rail": "0", width: "sidebar" },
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
      paddingInlineStart: "4",
      paddingInlineEnd: "3",
      position: "relative",
      // A quiet line beneath it, from where its content starts to where it
      // ends, short of the sidebar and the window's edge.
      _after: {
        content: '""',
        position: "absolute",
        insetBlockEnd: "0",
        insetInlineStart: "4",
        insetInlineEnd: "3",
        _sidebarBeside: { insetInlineStart: "10" },
        _paneBeside: { insetInlineStart: "8" },
        ...quietLines.blockEnd,
      },
      // Lined up with the main content beneath it.
      _sidebarBeside: { paddingInlineStart: "10" },
      _paneBeside: { paddingInlineStart: "8" },
    },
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
      // Tighter beside the pane, so the finding keeps a comfortable measure.
      _paneBeside: { overflowY: "auto", paddingInline: "8" },
      _focusVisible: focusEdge,
    },
    // Beneath the main content, then beside it, where it scrolls on its own.
    pane: {
      display: "flex",
      flexDirection: "column",
      _paneBeside: { flexShrink: "0", width: "pane", minHeight: "0" },
    },
    // Lined up with the main content above it, until it moves beside it.
    paneContent: {
      paddingBlock: "4",
      paddingInline: "4",
      _sidebarBeside: { paddingInline: "10" },
      _paneBeside: { paddingInline: "4" },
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
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);

type SidebarSlot = "root" | "header" | "footer";

/** What frames a sidebar's navigation: the workspace's menu and search above, help below. */
export const sidebar = defineSlotRecipe({
  className: "sidebar",
  description: "The workspace's menu and search above a sidebar's navigation, and help below it.",
  slots: ["root", "header", "footer"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "3", flex: "1", minHeight: "0" },
    header: { display: "flex", flexDirection: "column", gap: "1", flexShrink: "0" },
    footer: { marginBlockStart: "auto", flexShrink: "0" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<SidebarSlot>);
