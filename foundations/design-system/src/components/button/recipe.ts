import { defineRecipe } from "@pandacss/dev";

import type { StrictRecipe } from "../../theme/strict.ts";

import { focusTint, focusUnderline } from "../../theme/focus.ts";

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
    borderRadius: "sm",
    cursor: "pointer",
    userSelect: "none",
    transitionProperty: "background-color, border-color, color",
    transitionDuration: "fast",
    transitionTimingFunction: "standard",
    _focusVisible: focusUnderline,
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
    // A square holding just an icon.
    iconOnly: { true: { paddingInline: "0", aspectRatio: "square" } },
    tone: {
      primary: {
        color: "accent.onSolid",
        background: "accent.solid",
        borderColor: "accent.edge",
        _hoverEnabled: { background: "accent.hover" },
      },
      secondary: {
        color: "text.default",
        background: "surface.panel",
        borderColor: "border.control",
        _hoverEnabled: { background: "surface.hover" },
        _focusVisible: focusTint,
      },
      // Within something else, such as a toast or a field: no edge or fill
      // until hovered, since its label or icon already shows it.
      plain: {
        color: "text.default",
        background: "transparent",
        borderColor: "transparent",
        _hoverEnabled: { background: "surface.hover" },
        _focusVisible: focusTint,
      },
      destructive: {
        color: "destructive.onSolid",
        background: "destructive.solid",
        borderColor: "destructive.edge",
        _hoverEnabled: { background: "destructive.hover" },
      },
    },
    // A pending button is under way rather than unavailable, so it doesn't
    // fade, and its icon turns.
    pending: {
      false: { _disabled: { cursor: "not-allowed", opacity: "disabled" } },
      true: { _disabled: { cursor: "progress" }, "& > svg": { animation: "loading" } },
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
