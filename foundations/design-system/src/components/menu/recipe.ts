import { defineSlotRecipe } from "@pandacss/dev";

import { focusTint, insetRing } from "../../theme/focus.ts";
import { fade } from "../../theme/motion.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot =
  | "positioner"
  | "popup"
  | "item"
  | "glyph"
  | "label"
  | "shortcut"
  | "groupLabel"
  | "separator";

/** A list of actions or choices in a popover: a menu's, or a select's options. */
export const menu = defineSlotRecipe({
  className: "menu",
  description: "A list of actions or choices in a popover, such as a menu or a select's options.",
  slots: ["positioner", "popup", "item", "glyph", "label", "shortcut", "groupLabel", "separator"],
  base: {
    // Above toasts, which sit above the page and its dialogs.
    positioner: { zIndex: "popup" },
    popup: {
      layerStyle: "popover",
      // At least as wide as what opened it, and never taller than the room it has.
      minWidth: "var(--anchor-width)",
      maxWidth: "var(--available-width)",
      maxHeight: "var(--available-height)",
      overflowY: "auto",
      padding: "1",
      outlineStyle: "none",
      ...fade("fast"),
    },
    item: {
      display: "flex",
      alignItems: "center",
      gap: "2",
      minHeight: "control",
      paddingInline: "2",
      borderRadius: "sm",
      textStyle: "interface.14",
      color: "text.default",
      // Link items read as items, not as links in text.
      textDecorationLine: "none",
      cursor: "pointer",
      userSelect: "none",
      outlineStyle: "none",
      paddingBlock: "1",
      // The pointer and the keyboard move one highlight, which is focus, so it
      // takes the focus tint: hover's fill would vanish on a raised surface in dark.
      "&[data-highlighted]": { ...focusTint, _highContrast: insetRing },
      "&[data-disabled]": { cursor: "not-allowed", opacity: "disabled" },
      // An action that can't be undone, in red even while highlighted.
      "&[data-destructive], &[data-destructive][data-highlighted]": { color: "destructive.text" },
    },
    // An item's icon, or the check of a chosen one, in a column of its own.
    glyph: {
      display: "flex",
      flexShrink: "0",
      width: "4",
      color: "text.muted",
      "[data-highlighted] > &, [data-destructive] > &": { color: "inherit" },
    },
    label: { flex: "1", minWidth: "0" },
    // At the end of the row, apart from the label.
    shortcut: { display: "flex", marginInlineStart: "4" },
    // In line with the labels of its items: past their padding, icon column and gap.
    groupLabel: {
      display: "flex",
      alignItems: "center",
      minHeight: "control",
      paddingInlineStart: "8",
      paddingInlineEnd: "2",
      textStyle: "interface.12",
      fontWeight: "medium",
      color: "text.muted",
    },
    separator: {
      marginBlock: "1",
      marginInline: "-1",
      borderBlockStartWidth: "thin",
      borderBlockStartStyle: "solid",
      borderBlockStartColor: "border.default",
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
