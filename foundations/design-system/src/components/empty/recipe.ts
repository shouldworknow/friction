import { reveal } from "../../theme/motion.ts";
import { semanticColors } from "../../theme/semantic-colors.ts";
import { defineStrictSlotRecipe } from "../../theme/strict.ts";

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

export const empty = defineStrictSlotRecipe({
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
    root: {},
    words: {},
    title: {
      display: "flex",
      gap: "2",
      margin: "0",
      textStyle: "label.14",
      color: "text.default",
    },
    description: { margin: "0", color: "text.muted" },
    action: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2" },
    more: { display: "contents" },
    chevron: {
      display: "flex",
      color: "text.muted",
      transitionProperty: "transform",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
      transform: "rotate(-90deg)",
      "[data-panel-open] > &": { transform: "rotate(0deg)", transitionDuration: "normal" },
    },
    detail: { ...reveal, textAlign: "start" },
    // Space on the panel itself would remain while it's closed, since find-in-page keeps it in the layout.
    spacer: { paddingBlockStart: "3" },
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
      // Forced colors drop the fill and show this edge instead.
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "transparent",
      overflowWrap: "anywhere",
    },
    drawing: {
      width: "full",
      "& svg": { display: "block", width: "full", height: "auto" },
      ...paints,
      _highContrast: {
        "& [data-hidden]": { display: "none" },
        "& [data-forced-fill=face][data-fill]": { fill: "canvas" },
        "& [data-forced-fill=ink][data-fill]": { fill: "currentColor" },
        "& [data-forced-stroke=face][data-stroke]": { stroke: "canvas" },
        "& [data-forced-stroke=ink][data-stroke]": { stroke: "currentColor" },
      },
    },
    icon: { display: "flex", alignItems: "center", flexShrink: "0", height: "line" },
  },
  variants: {
    layout: {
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
      inline: {
        root: {
          display: "grid",
          gridTemplateColumns: "1fr auto",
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
    {
      layout: "page" as const,
      tone: "error" as const,
      css: { action: { marginInlineStart: "6" } },
    },
  ],
  defaultVariants: { layout: "page" as const, tone: "quiet" as const },
});
