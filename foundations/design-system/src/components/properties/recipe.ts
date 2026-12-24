import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const properties = defineStrictSlotRecipe({
  className: "properties",
  description: "Labelled values that describe something, such as a run's configuration.",
  slots: ["root", "item", "label", "value", "sections", "section", "title", "list"],
  base: {
    root: {
      display: "grid",
      gridTemplateColumns: "fit-content({sizes.shortened}) 1fr",
      columnGap: "6",
      rowGap: "2",
      margin: "0",
      textStyle: "interface.13",
    },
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
});
