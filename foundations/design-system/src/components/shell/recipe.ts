import { focusEdge, focusUnderline } from "../../theme/focus.ts";
import { defineStrictSlotRecipe } from "../../theme/strict.ts";

// Keeps what the keyboard reaches from hiding beneath the notice.
const clearOfNotice = {
  "&:has(.shell__notice)": { scrollPaddingBlockStart: "belowNotice" },
} as const;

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

export const shell = defineStrictSlotRecipe({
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
    "notice",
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
      height: "viewport",
    },
    skip: {
      srOnly: true,
      _focusVisible: {
        srOnly: false,
        layerStyle: "popover",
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
    // The shell reads this variable to tell whether the sidebar is a rail.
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
      _sidebarBeside: { paddingInlineStart: "10" },
      _paneBeside: { paddingInlineStart: "8" },
    },
    start: {
      flexGrow: "1",
      flexBasis: "shortened",
      minWidth: "0",
      // Actions move beneath a deep trail before they would cover it.
      "&:has(li:nth-child(3))": { flexBasis: "deepTrail" },
    },
    end: { display: "flex", alignItems: "center", gap: "2", flexShrink: "0" },
    content: {
      flex: "1",
      minHeight: "0",
      overflowY: "auto",
      ...clearOfNotice,
      _paneBeside: { display: "flex", overflowY: "hidden" },
    },
    main: {
      flex: "1",
      minWidth: "0",
      paddingBlock: "8",
      paddingInline: "4",
      _sidebarBeside: { paddingInline: "10" },
      ...clearOfNotice,
      _paneBeside: { overflowY: "auto", paddingInline: "8" },
      _focusVisible: focusEdge,
    },
    // Covers the space above it too, so nothing shows there as the page scrolls.
    notice: {
      marginBlockStart: "-8",
      marginBlockEnd: "3",
      paddingBlockStart: "8",
      paddingBlockEnd: "3",
      background: "surface.page",
      // In a narrow window it would take much of the height.
      _sidebarBeside: { position: "sticky", insetBlockStart: "0", zIndex: "notice" },
      // Sticks within its scroller's padding, which only the main content has.
      _paneBeside: { insetBlockStart: "-8" },
    },
    pane: {
      display: "flex",
      flexDirection: "column",
      _paneBeside: { flexShrink: "0", width: "pane", minHeight: "0" },
    },
    paneContent: {
      paddingBlock: "4",
      paddingInline: "4",
      _sidebarBeside: { paddingInline: "10" },
      _paneBeside: { paddingInline: "4" },
    },
    paneLine: {
      flexShrink: "0",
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
});

export const standalone = defineStrictSlotRecipe({
  className: "standalone",
  description: "A page outside the shell: one narrow column in the middle.",
  slots: ["root", "column"],
  base: {
    root: {
      layerStyle: "page",
      display: "flex",
      justifyContent: "center",
      minHeight: "viewport",
      paddingBlock: "16",
      paddingInline: "4",
    },
    // Unlike centering it in the page, keeps its top reachable once it's too tall to fit.
    column: { width: "full", maxWidth: "dialog", marginBlock: "auto" },
  },
});

export const sidebar = defineStrictSlotRecipe({
  className: "sidebar",
  description: "The workspace's menu and search above a sidebar's navigation, and help below it.",
  slots: ["root", "header", "footer"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "3", flex: "1", minHeight: "0" },
    header: { display: "flex", flexDirection: "column", gap: "1", flexShrink: "0" },
    footer: { marginBlockStart: "auto", flexShrink: "0" },
  },
});
