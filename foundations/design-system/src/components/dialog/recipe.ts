import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "backdrop" | "viewport" | "popup" | "title" | "description" | "actions";

// Fades in and out, which suits reduced motion too.
const fade = {
  transitionProperty: "opacity",
  transitionDuration: "normal",
  transitionTimingFunction: "standard",
  "&[data-starting-style]": { opacity: "hidden" },
  "&[data-ending-style]": { opacity: "hidden" },
} as const;

export const dialog = defineSlotRecipe({
  className: "dialog",
  description: "A task that needs a person's attention before they return to the page.",
  slots: ["backdrop", "viewport", "popup", "title", "description", "actions"],
  base: {
    backdrop: {
      position: "fixed",
      inset: "0",
      background: "backdrop",
      opacity: "backdrop",
      ...fade,
    },
    viewport: {
      position: "fixed",
      inset: "0",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "4",
    },
    popup: {
      layerStyle: "modal",
      display: "flex",
      flexDirection: "column",
      gap: "2",
      width: "full",
      maxWidth: "dialog",
      padding: "5",
      ...fade,
      _focusVisible: { outlineWidth: "focus", outlineStyle: "solid", outlineColor: "focus.ring" },
    },
    title: { margin: "0", textStyle: "reading.16", fontWeight: "medium" },
    description: { margin: "0", textStyle: "interface.14", color: "text.muted" },
    // The completing action comes last, where the eye ends.
    actions: {
      display: "flex",
      flexWrap: "wrap",
      justifyContent: "flex-end",
      gap: "2",
      marginBlockStart: "3",
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
