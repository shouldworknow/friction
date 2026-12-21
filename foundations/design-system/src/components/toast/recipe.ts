import { defineSlotRecipe } from "@pandacss/dev";

import { focusEdge } from "../../theme/focus.ts";
import { fade } from "../../theme/motion.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "viewport" | "toast" | "icon" | "content" | "title" | "description" | "actions";

export const toast = defineSlotRecipe({
  className: "toast",
  description: "A brief message about something that just happened, which goes by itself.",
  slots: ["viewport", "toast", "icon", "content", "title", "description", "actions"],
  base: {
    // In the window's corner, above dialogs, newest at the bottom.
    viewport: {
      position: "fixed",
      insetBlockEnd: "4",
      insetInlineEnd: "4",
      zIndex: "toast",
      display: "flex",
      flexDirection: "column-reverse",
      gap: "2",
      width: "toast",
      maxWidth: "full",
      // F6 brings focus here, before Tab moves through the toasts.
      _focusVisible: focusEdge,
    },
    toast: {
      layerStyle: "popover",
      display: "flex",
      alignItems: "flex-start",
      gap: "3",
      padding: "3",
      textStyle: "interface.14",
      // Beyond the limit, the oldest wait until there's room.
      "&[data-limited]": { display: "none" },
      ...fade("normal"),
    },
    // Centred on the title's first line.
    icon: { display: "flex", alignItems: "center", height: "line" },
    content: { display: "flex", flexDirection: "column", gap: "1", flex: "1", minWidth: "0" },
    title: { margin: "0", fontWeight: "medium", color: "text.default" },
    description: { margin: "0", color: "text.muted" },
    actions: { display: "flex", alignItems: "center", gap: "1", flexShrink: "0" },
  },
  variants: {
    // The icon carries the tone's color, as on a notice.
    tone: {
      neutral: { icon: { color: "text.muted" } },
      success: { icon: { color: "success.text" } },
      warning: { icon: { color: "warning.text" } },
      error: { icon: { color: "error.text" } },
    },
  },
  defaultVariants: { tone: "neutral" as const },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
