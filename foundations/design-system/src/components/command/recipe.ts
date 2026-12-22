import { defineSlotRecipe } from "@pandacss/dev";

import { withoutRing } from "../../theme/focus.ts";
import { appear } from "../../theme/motion.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot =
  | "viewport"
  | "popup"
  | "search"
  | "input"
  | "body"
  | "results"
  | "group"
  | "result"
  | "name"
  | "within"
  | "match"
  | "message"
  | "hint"
  | "keys";

/** Searches and commands in a dialog, such as from the sidebar's search. */
export const commandPalette = defineSlotRecipe({
  className: "commandPalette",
  description: "Searches and commands in a dialog, opened from anywhere with a shortcut.",
  slots: [
    "viewport",
    "popup",
    "search",
    "input",
    "body",
    "results",
    "group",
    "result",
    "name",
    "within",
    "match",
    "message",
    "hint",
    "keys",
  ],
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
      overflow: "hidden",
      ...appear("fromCentre"),
    },
    // A launcher's field: large, without an edge of its own, after a search
    // icon, with a strong line beneath, its only structure. Focus stays in it
    // while the palette is open, and its caret shows where; forced colors
    // keep the system outline. Its text starts where the results' names do.
    search: {
      display: "flex",
      alignItems: "center",
      gap: "2",
      flexShrink: "0",
      height: "12",
      paddingInline: "4",
      color: "text.muted",
      borderBlockEndWidth: "thin",
      borderBlockEndStyle: "solid",
      borderBlockEndColor: "border.strong",
    },
    input: {
      ...withoutRing,
      flex: "1",
      minWidth: "0",
      height: "full",
      padding: "0",
      textStyle: "interface.16",
      color: "text.default",
      background: "transparent",
      borderStyle: "none",
      _placeholder: { color: "text.muted" },
    },
    body: { display: "flex", flexDirection: "column", minHeight: "0", padding: "2" },
    // Spaced from the field by their own margin rather than a gap, which
    // the messages would add to while empty: they stay, to be announced.
    results: {
      overflowY: "auto",
      // Roomier than a menu's items, as in a launcher.
      "& .commandPalette__result": { minHeight: "commandResult" },
      maxHeight: "commandPaletteResults",
      outlineStyle: "none",
      "&[data-empty]": { display: "none" },
    },
    group: { "& + &": { marginBlockStart: "1" } },
    // A result, as a menu's item, made roomier from its results, which
    // outrank the item's own height.
    result: {},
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
      "&:not(:empty)": { paddingBlock: "2", paddingInline: "2" },
    },
    // What typing will search, after the places to go.
    hint: {
      margin: "0",
      paddingBlock: "2",
      paddingInline: "2",
      textStyle: "interface.13",
      color: "text.muted",
    },
    // How to move through it, at its foot.
    keys: {
      display: "flex",
      gap: "4",
      flexShrink: "0",
      paddingBlock: "2",
      paddingInline: "4",
      textStyle: "interface.12",
      color: "text.muted",
      borderBlockStartWidth: "thin",
      borderBlockStartStyle: "solid",
      borderBlockStartColor: "border.default",
      "& > span": { display: "flex", alignItems: "center", gap: "1" },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
