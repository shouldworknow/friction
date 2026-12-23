import { defineSlotRecipe } from "@pandacss/dev";

import { appear, fade } from "../../theme/motion.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot =
  | "backdrop"
  | "viewport"
  | "popup"
  | "header"
  | "title"
  | "description"
  | "form"
  | "actions"
  | "close";

export const dialog = defineSlotRecipe({
  className: "dialog",
  description: "A task that needs a person's attention before they return to the page.",
  slots: [
    "backdrop",
    "viewport",
    "popup",
    "header",
    "title",
    "description",
    "form",
    "actions",
    "close",
  ],
  base: {
    backdrop: {
      position: "fixed",
      inset: "0",
      background: "backdrop",
      opacity: "backdrop",
      ...fade("normal"),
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
    // Its close button sits in its corner.
    popup: {
      position: "relative",
      layerStyle: "modal",
      // Focused itself where it starts there, it's plainly where focus is.
      outlineStyle: "none",
      display: "flex",
      flexDirection: "column",
      // What the dialog asks for stands apart from what it explains, and from its actions.
      gap: "5",
      width: "full",
      maxWidth: "dialog",
      // Centered while it fits, and from the top once it doesn't.
      marginBlock: "auto",
      padding: "5",
      ...appear("fromCentre"),
    },
    header: { display: "flex", flexDirection: "column", gap: "2" },
    // Its title keeps clear of the close button; its description, beneath
    // the button, uses the dialog's full width.
    title: { paddingInlineEnd: "8" },
    description: { textStyle: "interface.14", color: "text.muted" },
    form: { display: "contents" },
    // The completing action comes last, where the eye ends.
    actions: {
      display: "flex",
      flexWrap: "wrap",
      justifyContent: "flex-end",
      gap: "2",
    },
    // In the top corner: centred on the title's first line, as tall as it,
    // and in line with the actions' end.
    close: {
      position: "absolute",
      insetBlockStart: "5",
      insetInlineEnd: "5",
      display: "flex",
      alignItems: "center",
      height: "line",
      textStyle: "reading.16",
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
