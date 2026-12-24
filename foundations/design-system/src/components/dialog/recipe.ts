import { appear, fade } from "../../theme/motion.ts";
import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const dialog = defineStrictSlotRecipe({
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
    viewport: {
      position: "fixed",
      inset: "0",
      display: "flex",
      justifyContent: "center",
      padding: "4",
      overflowY: "auto",
    },
    popup: {
      position: "relative",
      layerStyle: "modal",
      outlineStyle: "none",
      display: "flex",
      flexDirection: "column",
      gap: "5",
      width: "full",
      maxWidth: "dialog",
      // Unlike centering it in the viewport, keeps its top reachable once it's too tall to fit.
      marginBlock: "auto",
      padding: "5",
      ...appear("fromCentre"),
    },
    header: { display: "flex", flexDirection: "column", gap: "2" },
    title: { paddingInlineEnd: "8" },
    description: { textStyle: "interface.14", color: "text.muted" },
    form: { display: "contents" },
    actions: {
      display: "flex",
      flexWrap: "wrap",
      justifyContent: "flex-end",
      gap: "2",
    },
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
});
