import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "backdrop" | "viewport" | "popup" | "header" | "description" | "actions";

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
  slots: ["backdrop", "viewport", "popup", "header", "description", "actions"],
  base: {
    backdrop: {
      position: "fixed",
      inset: "0",
      background: "backdrop",
      opacity: "backdrop",
      ...fade,
    },
    // Scrolls a dialog taller than the window, such as at high zoom.
    viewport: {
      position: "fixed",
      inset: "0",
      display: "flex",
      justifyContent: "center",
      padding: "4",
      overflowY: "auto",
    },
    popup: {
      layerStyle: "modal",
      display: "flex",
      flexDirection: "column",
      // What the dialog asks for stands apart from what it explains, and from its actions.
      gap: "5",
      width: "full",
      maxWidth: "dialog",
      // Centered while it fits, and from the top once it doesn't.
      marginBlock: "auto",
      padding: "5",
      ...fade,
    },
    header: { display: "flex", flexDirection: "column", gap: "2" },
    description: { textStyle: "interface.14", color: "text.muted" },
    // The completing action comes last, where the eye ends.
    actions: {
      display: "flex",
      flexWrap: "wrap",
      justifyContent: "flex-end",
      gap: "2",
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
