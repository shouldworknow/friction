import { focusEdge } from "../../theme/focus.ts";
import { defineStrictSlotRecipe } from "../../theme/strict.ts";

const step = "{spacing.2}";
const shrink = 0.05;

// Base UI measures neither height for a toast on its way out.
const front = "var(--toast-frontmost-height, var(--toast-height, auto))";

// A calculation can't use `auto`.
const frontLength = "var(--toast-frontmost-height, var(--toast-height, 0px))";

// Shrinking takes some off its top, so each is raised by that too, to peek a whole step.
const stacked = `calc(var(--toast-index) * (${step} + ${frontLength} * ${shrink}) * -1)`;
const fanned = `calc(var(--toast-offset-y) * -1 - var(--toast-index) * ${step})`;
const smaller = `scale(calc(1 - var(--toast-index) * ${shrink}))`;

export const toast = defineStrictSlotRecipe({
  className: "toast",
  description: "A brief message about something that just happened, which goes by itself.",
  slots: ["viewport", "toast", "content", "icon", "text", "title", "description", "actions"],
  base: {
    viewport: {
      position: "fixed",
      insetBlockEnd: "4",
      insetInlineEnd: "4",
      zIndex: "toast",
      width: "toast",
      maxWidth: "full",
      height: front,
      _focusVisible: focusEdge,
    },
    toast: {
      layerStyle: "popover",
      position: "absolute",
      insetInlineEnd: "0",
      insetBlockEnd: "0",
      width: "full",
      padding: "3",
      textStyle: "interface.14",
      transformOrigin: "bottom",
      height: front,
      overflow: "hidden",
      transform: `translateY(${stacked}) ${smaller}`,
      transitionProperty: "transform, height, opacity, visibility",
      transitionDuration: "slow",
      transitionTimingFunction: "standard",
      "&[data-expanded]": {
        height: "var(--toast-height)",
        overflow: "visible",
        transform: `translateY(${fanned})`,
      },
      "&[data-starting-style]": { opacity: "hidden", transform: "translateY(100%)" },
      "&[data-ending-style]": {
        opacity: "hidden",
        transform: `translateY(calc(${stacked} + 100%)) ${smaller}`,
        transitionDuration: "normal",
      },
      "&[data-expanded][data-ending-style]": { transform: `translateY(calc(${fanned} + 100%))` },
      "&[data-limited]": { opacity: "hidden", visibility: "hidden" },
      // Covers the gap beneath, so a pointer crossing it keeps the stack fanned out.
      _after: {
        content: '""',
        position: "absolute",
        insetInline: "0",
        insetBlockEnd: "0",
        transform: "translateY(100%)",
        height: "0",
        paddingBlockStart: "2",
      },
    },
    content: {
      display: "flex",
      alignItems: "flex-start",
      gap: "3",
      transitionProperty: "opacity",
      transitionDuration: "normal",
      transitionTimingFunction: "standard",
      "&[data-behind]:not([data-expanded])": { opacity: "hidden" },
      "&:not([data-behind])": { transitionDelay: "fast" },
    },
    icon: { display: "flex", alignItems: "center", height: "line" },
    text: { display: "flex", flexDirection: "column", gap: "1", flex: "1", minWidth: "0" },
    title: { margin: "0", textStyle: "label.14", color: "text.default" },
    description: { margin: "0", color: "text.muted" },
    actions: {
      display: "flex",
      alignItems: "center",
      gap: "1",
      flexShrink: "0",
      height: "line",
    },
  },
  variants: {
    tone: {
      neutral: { icon: { color: "text.muted" } },
      success: {
        toast: { background: "success.surface", borderColor: "success.border" },
        icon: { color: "success.text" },
      },
      warning: {
        toast: { background: "warning.surface", borderColor: "warning.border" },
        icon: { color: "warning.text" },
      },
      error: {
        toast: { background: "error.surface", borderColor: "error.border" },
        icon: { color: "error.text" },
      },
    },
  },
  defaultVariants: { tone: "neutral" as const },
});
