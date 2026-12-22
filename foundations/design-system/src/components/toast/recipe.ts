import { defineSlotRecipe } from "@pandacss/dev";

import { focusEdge } from "../../theme/focus.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot =
  | "viewport"
  | "toast"
  | "content"
  | "icon"
  | "text"
  | "title"
  | "description"
  | "actions";

// A step between toasts: how far each peeks above the one in front of it, and
// the gap between them once fanned out, which the gap beneath each covers.
const step = "{spacing.2}";
// How much smaller each is than the one in front of it.
const shrink = 0.05;

export const toast = defineSlotRecipe({
  className: "toast",
  description: "A brief message about something that just happened, which goes by itself.",
  slots: ["viewport", "toast", "content", "icon", "text", "title", "description", "actions"],
  base: {
    // In the window's corner, above dialogs, as tall as the newest toast,
    // which the others stack above.
    viewport: {
      position: "fixed",
      insetBlockEnd: "4",
      insetInlineEnd: "4",
      zIndex: "toast",
      width: "toast",
      maxWidth: "full",
      height: "var(--toast-frontmost-height)",
      // F6 brings focus here, before Tab moves through the toasts.
      _focusVisible: focusEdge,
    },
    // Stacked: the newest in front, each before it a step above the one in
    // front of it, a little smaller and as tall as the newest. Fanned out
    // while pointed at or focused, newest at the bottom, each at its own
    // height. Arrives from below and fades as it goes.
    toast: {
      layerStyle: "popover",
      position: "absolute",
      insetInlineEnd: "0",
      insetBlockEnd: "0",
      width: "full",
      padding: "3",
      textStyle: "interface.14",
      transformOrigin: "bottom",
      height: "var(--toast-frontmost-height)",
      // Raised by what shrinking takes off its top as well, so it peeks a whole step.
      transform: `translateY(calc(var(--toast-index) * (${step} + var(--toast-frontmost-height) * ${shrink}) * -1)) scale(calc(1 - var(--toast-index) * ${shrink}))`,
      transitionProperty: "transform, height, opacity",
      transitionDuration: "slow",
      transitionTimingFunction: "standard",
      "&[data-expanded]": {
        height: "var(--toast-height)",
        transform: `translateY(calc(var(--toast-offset-y) * -1 - var(--toast-index) * ${step}))`,
      },
      "&[data-starting-style]": { opacity: "hidden", transform: "translateY(100%)" },
      "&[data-ending-style]": { opacity: "hidden", transitionDuration: "normal" },
      // Beyond the limit, the oldest wait until there's room.
      "&[data-limited]": { display: "none" },
      // The gap beneath it belongs to it, so a pointer crossing from one
      // toast to the next keeps the stack fanned out.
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
      height: "full",
      transitionProperty: "opacity",
      transitionDuration: "normal",
      transitionTimingFunction: "standard",
      "&[data-behind]:not([data-expanded])": { opacity: "hidden", overflow: "hidden" },
    },
    // Centred on the title's first line.
    icon: { display: "flex", alignItems: "center", height: "line" },
    text: { display: "flex", flexDirection: "column", gap: "1", flex: "1", minWidth: "0" },
    title: { margin: "0", fontWeight: "medium", color: "text.default" },
    description: { margin: "0", color: "text.muted" },
    // Centred on the title's first line, as the icon is.
    actions: {
      display: "flex",
      alignItems: "center",
      gap: "1",
      flexShrink: "0",
      height: "line",
    },
  },
  variants: {
    // Tinted with its tone, as a notice is, so the outcome shows at a glance.
    // The icon's shape and the words say the same.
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
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
