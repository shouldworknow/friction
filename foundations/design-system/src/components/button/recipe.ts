import { defineStrictRecipe } from "../../theme/strict.ts";

import { focusBar, focusTint, focusUnderline } from "../../theme/focus.ts";

export const button = defineStrictRecipe({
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
    _disabled: { cursor: "not-allowed", opacity: "disabled" },
  },
  variants: {
    size: {
      default: {
        height: "control",
        paddingInline: "3",
        textStyle: "label.14",
      },
      small: {
        height: "controlSmall",
        paddingInline: "2",
        textStyle: "label.13",
      },
    },
    iconOnly: {
      true: { paddingInline: "0", aspectRatio: "square", _focusVisible: focusBar },
    },
    emphasis: {
      primary: {
        color: "accent.onSolid",
        backgroundColor: "accent.solid",
        borderColor: "accent.edge",
        boxShadow: "control",
        _hoverEnabled: { backgroundColor: "accent.hover" },
      },
      secondary: {
        color: "text.default",
        backgroundColor: "surface.button",
        borderColor: "border.button",
        boxShadow: "control",
        _hoverEnabled: { backgroundColor: "surface.buttonHover" },
        _focusVisible: focusTint,
      },
      plain: {
        color: "text.default",
        backgroundColor: "transparent",
        borderColor: "transparent",
        // Hover's fill would otherwise replace focus's tint.
        _hoverEnabled: { backgroundColor: "surface.hover", _focusVisible: focusTint },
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
    pending: {
      true: {
        _disabled: { cursor: "progress", opacity: "opaque" },
        "& > svg": { animation: "loading" },
      },
    },
  },
  compoundVariants: [
    {
      emphasis: "plain" as const,
      iconOnly: true as const,
      css: { color: "text.muted", _hoverEnabled: { color: "text.default" } },
    },
  ],
});
