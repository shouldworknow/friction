import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot =
  | "root"
  | "item"
  | "header"
  | "aspect"
  | "facts"
  | "figure"
  | "recurrence"
  | "term"
  | "detail"
  | "none"
  | "explanation";

const divider = {
  borderBlockStartWidth: "thin",
  borderBlockStartStyle: "solid",
  borderBlockStartColor: "border.default",
} as const;

export const comparisonList = defineSlotRecipe({
  className: "comparisonList",
  description:
    "How each aspect of an Experience differs after a Change: its kind, Evidence and recurrence.",
  slots: [
    "root",
    "item",
    "header",
    "aspect",
    "facts",
    "figure",
    "recurrence",
    "term",
    "detail",
    "none",
    "explanation",
  ],
  base: {
    root: { display: "flex", flexDirection: "column", margin: "0", padding: "0" },
    item: {
      listStyle: "none",
      display: "flex",
      flexDirection: "column",
      gap: "2",
      paddingBlock: "4",
      textStyle: "interface.14",
      "& + &": divider,
    },
    header: { display: "flex", flexDirection: "column", gap: "1" },
    // A link where it leads to a Finding, in the document's link style.
    aspect: { fontWeight: "medium" },
    facts: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "3",
      textStyle: "interface.13",
      color: "text.muted",
    },
    figure: { fontWeight: "medium", color: "text.default" },
    // The Baseline above the Experience with the Change: their terms, squares
    // and counts each share an edge.
    recurrence: {
      display: "grid",
      gridTemplateColumns: "repeat(3, max-content)",
      columnGap: "4",
      rowGap: "1",
      alignItems: "center",
      margin: "0",
      textStyle: "interface.13",
      fontVariantNumeric: "tabular-nums",
    },
    term: { color: "text.muted" },
    detail: {
      display: "grid",
      gridColumn: "2 / -1",
      gridTemplateColumns: "subgrid",
      alignItems: "center",
      margin: "0",
    },
    none: { color: "text.muted" },
    explanation: { color: "text.default" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
