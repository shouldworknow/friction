import { defineSlotRecipe } from "@pandacss/dev";

import { semanticColors } from "../../theme/semantic-colors.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

// The roles a scene marks its colors with, each painted from the theme's
// illustration color of the same name.
const illustration = semanticColors.illustration;
// Object.keys gives plain strings: this narrows them to the roles' names.
const roles = Object.keys(illustration).filter(
  (role): role is keyof typeof illustration => role in illustration,
);

type Paint = `illustration.${(typeof roles)[number]}`;

const paints: Record<string, { fill: Paint } | { stroke: Paint }> = {};
for (const role of roles) {
  const color: Paint = `illustration.${role}`;
  paints[`& [data-fill="${role}"]`] = { fill: color };
  paints[`& [data-stroke="${role}"]`] = { stroke: color };
}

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
    // A scene, as wide as the words beneath it, painted by role.
    drawing: {
      width: "full",
      "& svg": { display: "block", width: "full", height: "auto" },
      ...paints,
      // In forced colors, its lines take the color of the text around it and
      // its faces the canvas behind it, without its shading and texture.
      _highContrast: {
        "& [data-hidden]": { display: "none" },
        "& [data-forced-fill=face][data-fill]": { fill: "canvas" },
        "& [data-forced-fill=ink][data-fill]": { fill: "currentColor" },
        "& [data-forced-stroke=face][data-stroke]": { stroke: "canvas" },
        "& [data-forced-stroke=ink][data-stroke]": { stroke: "currentColor" },
      },
    },
    icon: { display: "flex", color: "text.muted" },
  },
  variants: {
    layout: {
      // A whole view: its scene above what it says, in a block centered in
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
        // A failure's icon, above what failed.
        icon: { marginBlockEnd: "3" },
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
    // A failure's icon takes the error's color.
    tone: { quiet: {}, error: { icon: { color: "error.text" } } },
  },
  defaultVariants: { layout: "page" as const, tone: "quiet" as const },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
