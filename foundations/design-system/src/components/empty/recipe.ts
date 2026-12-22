import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot =
  | "root"
  | "drawing"
  | "icon"
  | "words"
  | "title"
  | "description"
  | "action"
  | "detail"
  | "report";

export const empty = defineSlotRecipe({
  className: "empty",
  description:
    "Stands in for a view with nothing to show: nothing yet, no results, or because of an error.",
  slots: ["root", "drawing", "icon", "words", "title", "description", "action", "detail", "report"],
  base: {
    // Each size lays out its own.
    root: {},
    words: {},
    title: { margin: "0", textStyle: "interface.14", fontWeight: "medium", color: "text.default" },
    description: { margin: "0", color: "text.muted" },
    action: { display: "flex", flexWrap: "wrap", gap: "2" },
    // Technical detail, for a report, set apart beneath.
    detail: { textAlign: "start" },
    // The detail, with the button that copies it at the end of its first line.
    report: {
      display: "grid",
      gridTemplateColumns: "1fr auto",
      alignItems: "start",
      gap: "2",
      overflowWrap: "anywhere",
    },
    // Lines in the drawing's color, faint lines and faces in theirs.
    drawing: {
      width: "drawing",
      height: "drawing",
      color: "text.muted",
      "& [data-fill]": { fill: "surface.page" },
      "& [data-sunken]": { fill: "surface.sunken" },
      "& [data-faint]": { stroke: "border.strong" },
      "& [data-accent]": { stroke: "error.text" },
      // In forced colors, it draws in the color of the text around it, on the
      // canvas behind it.
      _highContrast: {
        color: "inherit",
        "& [data-fill], & [data-sunken]": { fill: "canvas" },
        "& [data-faint], & [data-accent]": { stroke: "currentColor" },
      },
    },
    icon: { display: "flex", color: "text.muted" },
  },
  variants: {
    layout: {
      // A whole view: a drawing above what it says, in a block centered in
      // the view that reads from its leading edge.
      page: {
        root: {
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          width: "emptyState",
          maxWidth: "full",
          marginInline: "auto",
          paddingBlock: "16",
          paddingInline: "4",
        },
        drawing: { marginBlockEnd: "4" },
        words: { display: "flex", flexDirection: "column", gap: "1" },
        description: { textStyle: "interface.14" },
        action: { marginBlockStart: "5" },
        detail: { alignSelf: "stretch", marginBlockStart: "5" },
      },
      // Part of a view, such as a table: what it says in a row, with its
      // action at the end, so it stays as short as a few rows. Its words line
      // up with a table's cells.
      inline: {
        root: {
          display: "grid",
          gridTemplateColumns: "auto 1fr auto",
          // Details open beneath the words, on their edge, as on a page.
          gridTemplateAreas: '"icon words action" ". detail detail"',
          alignItems: "start",
          paddingBlock: "5",
          paddingInline: "3",
          textAlign: "start",
        },
        icon: {
          gridArea: "icon",
          height: "line",
          alignItems: "center",
          marginInlineEnd: "2",
          textStyle: "interface.14",
        },
        words: { gridArea: "words", display: "flex", flexDirection: "column" },
        description: { textStyle: "interface.13" },
        action: { gridArea: "action", alignSelf: "center", marginInlineStart: "4" },
        detail: { gridArea: "detail", marginBlockStart: "3" },
      },
    },
    // A failure's icon, inline, takes the error's color.
    tone: { quiet: {}, error: { icon: { color: "error.text" } } },
  },
  defaultVariants: { layout: "page" as const, tone: "quiet" as const },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
