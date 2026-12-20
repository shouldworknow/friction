import { defineSlotRecipe } from "@pandacss/dev";

import { focusLink } from "../../theme/focus.ts";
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
    aspect: {
      fontWeight: "medium",
      color: "text.default",
      "a&": {
        textDecorationLine: "none",
        _hover: { textDecorationLine: "underline", textDecorationColor: "link.underline" },
        _focusVisible: focusLink,
      },
    },
    facts: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "3",
      textStyle: "interface.13",
      color: "text.muted",
    },
    figure: { fontWeight: "medium", color: "text.default" },
    // The Baseline above the Experience with the Change, their Runs lined up.
    recurrence: {
      display: "grid",
      gridTemplateColumns: "max-content max-content",
      columnGap: "4",
      rowGap: "1",
      alignItems: "center",
      margin: "0",
      textStyle: "interface.13",
      fontVariantNumeric: "tabular-nums",
    },
    term: { color: "text.muted" },
    detail: { margin: "0" },
    explanation: { color: "text.muted" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
