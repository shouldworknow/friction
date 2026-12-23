import { defineSlotRecipe } from "@pandacss/dev";

import { reveal } from "../../theme/motion.ts";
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
  | "more"
  | "chevron"
  | "detail"
  | "spacer"
  | "report";

export const empty = defineSlotRecipe({
  className: "empty",
  description:
    "Stands in for a view with nothing to show: nothing yet, no results, or because of an error.",
  slots: [
    "root",
    "drawing",
    "icon",
    "words",
    "title",
    "description",
    "action",
    "more",
    "chevron",
    "detail",
    "spacer",
    "report",
  ],
  base: {
    // Each size lays out its own.
    root: {},
    words: {},
    // A failure's icon on its line, before what failed.
    title: {
      display: "flex",
      gap: "2",
      margin: "0",
      textStyle: "interface.14",
      fontWeight: "medium",
      color: "text.default",
    },
    description: { margin: "0", color: "text.muted" },
    // Its action, and the button that opens its details, on one row.
    action: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2" },
    // The row and the details beneath it, laid out as the state's own parts.
    more: { display: "contents" },
    // Points across while the details are hidden, and down once shown.
    chevron: {
      display: "flex",
      color: "text.muted",
      transitionProperty: "transform",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
      transform: "rotate(-90deg)",
      "[data-panel-open] > &": { transform: "rotate(0deg)", transitionDuration: "normal" },
    },
    // Technical detail, for a report, set apart beneath.
    detail: { ...reveal, textAlign: "start" },
    // The space above the details, within their panel, so a closed panel,
    // which stays in the layout for find-in-page, takes none.
    spacer: { paddingBlockStart: "3" },
    // The detail in a quiet panel, with the button that copies it at the end
    // of its first line.
    report: {
      display: "grid",
      gridTemplateColumns: "1fr auto",
      alignItems: "start",
      gap: "2",
      paddingBlock: "2",
      paddingInlineStart: "3",
      paddingInlineEnd: "2",
      borderRadius: "md",
      background: "surface.sunken",
      // An edge only forced colors show, as they drop the fill.
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "transparent",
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
    // As tall as the title's line, its icon at its middle.
    icon: { display: "flex", alignItems: "center", flexShrink: "0", height: "line" },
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
        words: { display: "flex", flexDirection: "column", gap: "1" },
        description: { textStyle: "interface.14" },
        action: { marginBlockStart: "5" },
        detail: { alignSelf: "stretch" },
      },
      // Part of a view, such as a table: what it says in a row, with its
      // action at the end, so it stays as short as a few rows. Its words line
      // up with a table's cells.
      inline: {
        root: {
          display: "grid",
          gridTemplateColumns: "1fr auto",
          // Details open beneath the words, as on a page.
          gridTemplateAreas: '"words action" "detail detail"',
          alignItems: "start",
          paddingBlock: "5",
          paddingInline: "3",
          textAlign: "start",
        },
        words: { gridArea: "words", display: "flex", flexDirection: "column" },
        description: { textStyle: "interface.13" },
        action: { gridArea: "action", alignSelf: "center", marginInlineStart: "4" },
        detail: { gridArea: "detail" },
      },
    },
    // A failure's icon takes the error's color, and what follows its title
    // hangs on the title's edge, after the icon.
    tone: {
      quiet: {},
      error: {
        icon: { color: "error.text" },
        description: { marginInlineStart: "6" },
        detail: { marginInlineStart: "6" },
      },
    },
  },
  compoundVariants: [
    // On a page, its action hangs on the title's edge too; inline, it ends the row.
    {
      layout: "page" as const,
      tone: "error" as const,
      css: { action: { marginInlineStart: "6" } },
    },
  ],
  defaultVariants: { layout: "page" as const, tone: "quiet" as const },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
