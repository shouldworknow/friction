import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

import { focusEdge, focusTint, focusUnderline, insetRing } from "../../theme/focus.ts";

export const tabs = defineSlotRecipe({
  className: "tabs",
  description: "Views of related content, one at a time.",
  slots: ["root", "list", "tab", "panel"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "4" },
    list: {
      display: "flex",
      gap: "2",
      // Tabs keep their labels on one line and scroll when they don't fit.
      overflowX: "auto",
      borderBlockEndWidth: "thin",
      borderBlockEndStyle: "solid",
      borderBlockEndColor: "border.default",
    },
    tab: {
      display: "inline-flex",
      alignItems: "center",
      // Keeps each label on one line.
      flexShrink: "0",
      minHeight: "10",
      paddingInline: "2",
      textStyle: "interface.14",
      fontWeight: "medium",
      color: "text.muted",
      background: "transparent",
      // The selected tab's underline sits just above the list's border.
      borderBlockEndWidth: "focus",
      borderBlockEndStyle: "solid",
      borderBlockEndColor: "transparent",
      cursor: "pointer",
      transitionProperty: "color, background-color, border-color",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
      _hoverEnabled: { color: "text.default" },
      _focusVisible: { ...focusUnderline, ...focusTint },
      _selected: { color: "text.default", borderBlockEndColor: "border.selected" },
      _disabled: { cursor: "not-allowed", opacity: "disabled" },
      // Forced colors paint every border, so only the selected tab keeps one.
      _highContrast: {
        borderBlockEndStyle: "hidden",
        _selected: { borderBlockEndStyle: "solid" },
        _focusVisible: insetRing,
      },
    },
    panel: {
      // Inset like the tab labels, clear of the focus edge.
      paddingInline: "2",
      _focusVisible: focusEdge,
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "list" | "tab" | "panel">);
