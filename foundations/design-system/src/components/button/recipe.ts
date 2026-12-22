import { defineRecipe } from "@pandacss/dev";

import type { StrictRecipe } from "../../theme/strict.ts";

import { focusBar, focusTint, focusUnderline } from "../../theme/focus.ts";

export const button = defineRecipe({
  className: "button",
  description: "An action a person can take.",
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "2",
    whiteSpace: "nowrap",
    borderWidth: "thin",
    borderStyle: "solid",
    borderRadius: "md",
    cursor: "pointer",
    userSelect: "none",
    transitionProperty: "background-color, border-color, color, box-shadow",
    transitionDuration: "fast",
    transitionTimingFunction: "standard",
    _focusVisible: focusUnderline,
    // In the base, so what it sits in can undo the fade when it fades
    // already, such as a disabled field's.
    _disabled: { cursor: "not-allowed", opacity: "disabled" },
  },
  variants: {
    size: {
      // Weight after the text style, whose weight it overrides.
      default: {
        height: "control",
        paddingInline: "3",
        textStyle: "interface.14",
        fontWeight: "medium",
      },
      small: {
        height: "controlSmall",
        paddingInline: "2",
        textStyle: "interface.13",
        fontWeight: "medium",
      },
    },
    // A square holding just an icon. With no label to underline, a bar
    // beneath the icon shows focus with the tint.
    iconOnly: {
      true: { paddingInline: "0", aspectRatio: "square", _focusVisible: focusBar },
    },
    tone: {
      primary: {
        color: "accent.onSolid",
        backgroundColor: "accent.solid",
        borderColor: "accent.edge",
        boxShadow: "control",
        _hoverEnabled: { backgroundColor: "accent.hover" },
      },
      // Raised by its fill, a quiet edge and a soft shadow rather than drawn
      // around, since its label says what it is.
      secondary: {
        color: "text.default",
        backgroundColor: "surface.button",
        borderColor: "border.button",
        boxShadow: "control",
        _hoverEnabled: { backgroundColor: "surface.buttonHover" },
        _focusVisible: focusTint,
      },
      // Within something else, such as a toast or a field: no edge or fill
      // until hovered, since its label or icon already shows it.
      plain: {
        color: "text.default",
        backgroundColor: "transparent",
        borderColor: "transparent",
        // A shade of what it sits on, tinted or raised, rather than a gray of
        // its own, which would muddy a tint and vanish on a raised surface in dark.
        // Focus outlasts hover, since there's no edge to show it instead.
        _hoverEnabled: { backgroundColor: "text.default/6", _focusVisible: focusTint },
        _focusVisible: focusTint,
      },
      destructive: {
        color: "destructive.onSolid",
        backgroundColor: "destructive.solid",
        borderColor: "destructive.edge",
        boxShadow: "control",
        _hoverEnabled: { backgroundColor: "destructive.hover" },
      },
    },
    // A pending button is under way rather than unavailable, so it doesn't
    // fade, and its icon turns.
    pending: {
      true: {
        _disabled: { cursor: "progress", opacity: "opaque" },
        "& > svg": { animation: "loading" },
      },
    },
  },
  compoundVariants: [
    // A plain icon stays quiet beside the text it sits among until hovered.
    {
      tone: "plain" as const,
      iconOnly: true as const,
      css: { color: "text.muted", _hoverEnabled: { color: "text.default" } },
    },
  ],
  staticCss: ["*"],
} satisfies StrictRecipe);
