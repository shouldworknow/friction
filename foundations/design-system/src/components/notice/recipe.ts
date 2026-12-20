import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "root" | "icon" | "content" | "title" | "description" | "action";

export const notice = defineSlotRecipe({
  className: "notice",
  description: "Tells a person something about the page or what they did, and what they can do.",
  slots: ["root", "icon", "content", "title", "description", "action"],
  base: {
    root: {
      display: "flex",
      alignItems: "flex-start",
      gap: "3",
      paddingBlock: "3",
      paddingInline: "4",
      borderWidth: "thin",
      borderStyle: "solid",
      borderRadius: "md",
      textStyle: "interface.14",
      color: "text.default",
    },
    // Centred on the title's first line.
    icon: { display: "flex", alignItems: "center", height: "line" },
    content: { display: "flex", flexDirection: "column", gap: "1", flex: "1", minWidth: "0" },
    title: { fontWeight: "medium" },
    description: { color: "text.muted" },
    action: { display: "flex", gap: "2", flexShrink: "0", alignSelf: "center" },
  },
  variants: {
    // The icon carries the tone's color; its shape and the words say the same.
    tone: {
      neutral: {
        root: { background: "surface.sunken", borderColor: "border.default" },
        icon: { color: "text.muted" },
      },
      success: {
        root: { background: "success.surface", borderColor: "success.border" },
        icon: { color: "success.text" },
      },
      warning: {
        root: { background: "warning.surface", borderColor: "warning.border" },
        icon: { color: "warning.text" },
      },
      error: {
        root: { background: "error.surface", borderColor: "error.border" },
        icon: { color: "error.text" },
      },
    },
  },
  defaultVariants: { tone: "neutral" as const },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
