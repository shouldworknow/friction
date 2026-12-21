import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "root" | "layout" | "header" | "description" | "fields";

export const formSection = defineSlotRecipe({
  className: "formSection",
  description: "A part of a longer form, such as a page of settings, named beside its fields.",
  slots: ["root", "layout", "header", "description", "fields"],
  base: {
    root: {
      containerType: "inline-size",
      containerName: "form-section",
      // Sections that follow one another divide where they meet.
      "& + &": {
        marginBlockStart: "8",
        paddingBlockStart: "8",
        borderBlockStartWidth: "thin",
        borderBlockStartStyle: "solid",
        borderBlockStartColor: "border.default",
      },
    },
    // Its name above its fields, or beside them once there's room.
    layout: {
      display: "grid",
      gap: "4",
      _headerBeside: { gridTemplateColumns: "1fr 2fr", columnGap: "8" },
    },
    header: { display: "flex", flexDirection: "column", gap: "1" },
    description: { textStyle: "interface.13", color: "text.muted" },
    // No wider than a comfortable line, however wide the section.
    fields: {
      display: "flex",
      flexDirection: "column",
      gap: "5",
      minWidth: "0",
      maxWidth: "measure",
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
