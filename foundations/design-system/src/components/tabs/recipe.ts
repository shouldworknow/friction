import { defineStrictSlotRecipe } from "../../theme/strict.ts";

import { focusEdge, focusTint, focusUnderline, insetRing } from "../../theme/focus.ts";

export const tabs = defineStrictSlotRecipe({
  className: "tabs",
  description: "Views of related content, one at a time.",
  slots: ["root", "list", "tab", "spoken", "panel"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "4" },
    list: {
      display: "flex",
      overflowX: "auto",
    },
    tab: {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "2",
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
    spoken: { srOnly: true },
    panel: {
      paddingInline: "2",
      _focusVisible: focusEdge,
    },
  },
  variants: {
    appearance: {
      underline: {
        list: {
          gap: "2",
          borderBlockEndWidth: "thin",
          borderBlockEndStyle: "solid",
          borderBlockEndColor: "border.default",
        },
        tab: {
          minHeight: "10",
          textStyle: "label.14",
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
          textStyle: "label.13",
          borderWidth: "thin",
          borderStyle: "solid",
          borderColor: "transparent",
          borderRadius: "sm",
          _selected: {
            background: "surface.button",
            borderColor: "border.button",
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
});
