import { defineSlotRecipe } from "@pandacss/dev";

import { fade } from "../../theme/motion.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "viewport" | "popup" | "results" | "group" | "context" | "empty";

/** Searches and commands in a dialog, such as from the sidebar's search. */
export const commandPalette = defineSlotRecipe({
  className: "commandPalette",
  description: "Searches and commands in a dialog, opened from anywhere with a shortcut.",
  slots: ["viewport", "popup", "results", "group", "context", "empty"],
  base: {
    // Near the top, where the eye is, so results grow downwards without moving the field.
    viewport: {
      position: "fixed",
      inset: "0",
      display: "flex",
      alignItems: "flex-start",
      justifyContent: "center",
      padding: "4",
      paddingBlockStart: "16",
    },
    popup: {
      layerStyle: "modal",
      display: "flex",
      flexDirection: "column",
      gap: "2",
      width: "full",
      maxWidth: "palette",
      maxHeight: "full",
      padding: "2",
      ...fade("fast"),
    },
    results: {
      overflowY: "auto",
      maxHeight: "paletteResults",
      outlineStyle: "none",
      "&[data-empty]": { display: "none" },
    },
    group: { "& + &": { marginBlockStart: "1" } },
    // Where a result sits, such as a Finding's Investigation, after its name.
    context: {
      flexShrink: "1",
      minWidth: "0",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      textStyle: "interface.13",
      color: "text.muted",
      "[data-highlighted] &": { color: "inherit" },
    },
    empty: {
      textStyle: "interface.14",
      color: "text.muted",
      "&:not(:empty)": { paddingBlock: "2", paddingInline: "2" },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
