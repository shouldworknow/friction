import { defineRecipe } from "@pandacss/dev";

import { focusTint, focusUnderline } from "../../focus.ts";

// Variants come after the base in the cascade, so each tone repeats these.
const disabled = {
  cursor: "not-allowed",
  color: "text.muted",
  background: "surface.sunken",
  borderColor: "border.default",
} as const;

export const button = defineRecipe({
  className: "button",
  description: "An action a person can take.",
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "2",
    height: "control",
    paddingInline: "3",
    textStyle: "interface.14",
    fontWeight: "medium",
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
    tone: {
      primary: {
        color: "accent.onSolid",
        background: "accent.solid",
        borderColor: "accent.solid",
        _hoverEnabled: { background: "accent.hover", borderColor: "accent.hover" },
        _disabled: disabled,
      },
      secondary: {
        color: "text.default",
        background: "surface.panel",
        borderColor: "border.control",
        _hoverEnabled: { background: "surface.hover" },
        _focusVisible: focusTint,
        _disabled: disabled,
      },
    },
  },
  defaultVariants: { tone: "secondary" },
  staticCss: ["*"],
});
