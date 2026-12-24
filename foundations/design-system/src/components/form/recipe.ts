import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const formSection = defineStrictSlotRecipe({
  className: "formSection",
  description: "A part of a longer form, such as a page of settings, named beside its fields.",
  slots: ["root", "layout", "header", "description", "fields"],
  base: {
    root: {
      containerType: "inline-size",
      containerName: "form-section",
      "& + &": {
        marginBlockStart: "8",
        paddingBlockStart: "8",
        borderBlockStartWidth: "thin",
        borderBlockStartStyle: "solid",
        borderBlockStartColor: "border.default",
      },
    },
    layout: {
      display: "grid",
      gap: "4",
      _headerBeside: { gridTemplateColumns: "1fr 2fr", columnGap: "8" },
    },
    header: { display: "flex", flexDirection: "column", gap: "1" },
    description: { textStyle: "interface.13", color: "text.muted" },
    fields: {
      display: "flex",
      flexDirection: "column",
      gap: "5",
      minWidth: "0",
      maxWidth: "measure",
    },
  },
});
