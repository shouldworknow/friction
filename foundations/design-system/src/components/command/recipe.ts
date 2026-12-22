import { defineSlotRecipe } from "@pandacss/dev";

import { fade } from "../../theme/motion.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "viewport" | "popup" | "results" | "group" | "name" | "within" | "match" | "message";

/** Searches and commands in a dialog, such as from the sidebar's search. */
export const commandPalette = defineSlotRecipe({
  className: "commandPalette",
  description: "Searches and commands in a dialog, opened from anywhere with a shortcut.",
  slots: ["viewport", "popup", "results", "group", "name", "within", "match", "message"],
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
      width: "full",
      maxWidth: "commandPalette",
      maxHeight: "full",
      padding: "2",
      // Its search field follows the dialog's corners, less the space between.
      "& input": { borderRadius: "sm" },
      ...fade("fast"),
    },
    // Spaced from the field by their own margin rather than a gap, which
    // the messages would add to while empty: they stay, to be announced.
    results: {
      marginBlockStart: "2",
      overflowY: "auto",
      maxHeight: "commandPaletteResults",
      outlineStyle: "none",
      "&[data-empty]": { display: "none" },
    },
    group: { "& + &": { marginBlockStart: "1" } },
    // A result's name comes first: where it sits takes at most a third of
    // the row, and shortens to fit.
    name: { flex: "1", minWidth: "0" },
    within: {
      flexShrink: "1",
      minWidth: "0",
      maxWidth: "1/3",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      textStyle: "interface.13",
      color: "text.muted",
      "[data-highlighted] &": { color: "inherit" },
    },
    // What matches the query, in a result's name or where it sits.
    match: {
      fontWeight: "medium",
      color: "text.default",
      background: "transparent",
      "[data-highlighted] &": { color: "inherit" },
    },
    // Whether results are on their way, or none match.
    message: {
      textStyle: "interface.14",
      color: "text.muted",
      "&:not(:empty)": { paddingBlockStart: "2", paddingInline: "2" },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
