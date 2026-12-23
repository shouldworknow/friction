import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

export const properties = defineSlotRecipe({
  className: "properties",
  description: "Labelled values that describe something, such as a run's configuration.",
  slots: ["root", "item", "label", "value", "sections", "section", "title", "list"],
  base: {
    // Labels in a column as wide as the longest, values beside them.
    root: {
      display: "grid",
      // Labels take the room they need, up to a point, past which they wrap.
      gridTemplateColumns: "fit-content({sizes.shortened}) 1fr",
      columnGap: "6",
      rowGap: "2",
      margin: "0",
      textStyle: "interface.13",
    },
    // Sections whose labels share one column, so values line up throughout.
    sections: {
      display: "grid",
      gridTemplateColumns: "fit-content({sizes.shortened}) 1fr",
      columnGap: "6",
      rowGap: "6",
    },
    section: {
      display: "grid",
      gridColumn: "1 / -1",
      gridTemplateColumns: "subgrid",
      rowGap: "2",
    },
    title: { gridColumn: "1 / -1" },
    list: {
      display: "grid",
      gridColumn: "1 / -1",
      gridTemplateColumns: "subgrid",
      rowGap: "2",
      margin: "0",
      textStyle: "interface.13",
    },
    item: { display: "grid", gridColumn: "1 / -1", gridTemplateColumns: "subgrid" },
    label: { color: "text.muted" },
    value: { margin: "0", minWidth: "0", color: "text.default", overflowWrap: "anywhere" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<
  "root" | "item" | "label" | "value" | "sections" | "section" | "title" | "list"
>);
