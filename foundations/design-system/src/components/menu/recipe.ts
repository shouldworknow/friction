import { defineSlotRecipe } from "@pandacss/dev";

import { insetRing } from "../../theme/focus.ts";
import { fade } from "../../theme/motion.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "popup" | "item" | "glyph" | "label" | "groupLabel" | "separator";

/** A list of actions or choices in a popover: a menu's, or a select's options. */
export const menu = defineSlotRecipe({
  className: "menu",
  description: "A list of actions or choices in a popover, such as a menu or a select's options.",
  slots: ["popup", "item", "glyph", "label", "groupLabel", "separator"],
  base: {
    popup: {
      layerStyle: "popover",
      // At least as wide as what opened it, and never taller than the room it has.
      minWidth: "var(--anchor-width)",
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
      cursor: "pointer",
      userSelect: "none",
      outlineStyle: "none",
      // The pointer and the keyboard move one highlight, so hover and focus look alike here.
      "&[data-highlighted]": { background: "surface.hover", _highContrast: insetRing },
      "&[data-disabled]": { cursor: "not-allowed", opacity: "disabled" },
    },
    // An item's icon, or the check of a chosen one, in a column of its own.
    glyph: { display: "flex", flexShrink: "0", width: "4", color: "text.muted" },
    label: { flex: "1", minWidth: "0" },
    groupLabel: {
      display: "flex",
      alignItems: "center",
      minHeight: "control",
      paddingInline: "2",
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
