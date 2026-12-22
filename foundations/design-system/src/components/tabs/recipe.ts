import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

import { focusEdge, focusTint, focusUnderline, insetRing } from "../../theme/focus.ts";

type Slot = "root" | "list" | "tab" | "panel";

export const tabs = defineSlotRecipe({
  className: "tabs",
  description: "Views of related content, one at a time.",
  slots: ["root", "list", "tab", "panel"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "4" },
    list: {
      display: "flex",
      // Tabs keep their labels on one line and scroll when they don't fit.
      overflowX: "auto",
    },
    tab: {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      // Keeps each label on one line.
      flexShrink: "0",
      paddingInline: "2",
      color: "text.muted",
      background: "transparent",
      cursor: "pointer",
      transitionProperty: "color, background-color, border-color",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
      _hoverEnabled: { color: "text.default" },
      _focusVisible: { ...focusUnderline, ...focusTint },
      _selected: { color: "text.default" },
      _disabled: { cursor: "not-allowed", opacity: "disabled" },
    },
    panel: {
      // Inset like the tab labels, clear of the focus edge.
      paddingInline: "2",
      _focusVisible: focusEdge,
    },
  },
  variants: {
    appearance: {
      // Views of one thing, such as a Finding's summary and Evidence.
      underline: {
        list: {
          gap: "2",
          borderBlockEndWidth: "thin",
          borderBlockEndStyle: "solid",
          borderBlockEndColor: "border.default",
        },
        tab: {
          minHeight: "10",
          textStyle: "interface.14",
          // After the text style, whose weight it overrides.
          fontWeight: "medium",
          // The selected tab's underline sits just above the list's border.
          borderBlockEndWidth: "focus",
          borderBlockEndStyle: "solid",
          borderBlockEndColor: "transparent",
          _selected: { borderBlockEndColor: "border.selected" },
          // Forced colors paint every border, so only the selected tab keeps one.
          _highContrast: {
            borderBlockEndStyle: "hidden",
            _selected: { borderBlockEndStyle: "solid" },
            _focusVisible: insetRing,
          },
        },
      },
      // Parallel things of one kind, such as Runs, in a compact space.
      segmented: {
        list: {
          alignSelf: "flex-start",
          maxWidth: "full",
          gap: "1",
          padding: "1",
          background: "surface.sunken",
          borderWidth: "thin",
          borderStyle: "solid",
          borderColor: "border.default",
          borderRadius: "lg",
        },
        tab: {
          minHeight: "6",
          minWidth: "8",
          textStyle: "interface.13",
          fontWeight: "medium",
          borderWidth: "thin",
          borderStyle: "solid",
          borderColor: "transparent",
          borderRadius: "sm",
          // Raised like a button, among the others set into the track.
          _selected: {
            background: "surface.raised",
            borderColor: "border.default",
            boxShadow: "control",
          },
          _highContrast: {
            borderStyle: "hidden",
            _selected: { borderStyle: "solid" },
            _focusVisible: insetRing,
          },
        },
      },
    },
  },
  defaultVariants: { appearance: "underline" as const },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
