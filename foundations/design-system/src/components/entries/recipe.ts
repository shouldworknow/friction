import { focusLink } from "../../theme/focus.ts";
import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const entries = defineStrictSlotRecipe({
  className: "entries",
  description: "Things to read about before opening one.",
  slots: ["root", "item", "words", "link", "description", "aside"],
  base: {
    // Reaches past the text above it, so its words line up with it, as a flush table's do.
    root: { display: "flex", flexDirection: "column", marginInline: "-3" },
    item: {
      position: "relative",
      display: "flex",
      flexWrap: "wrap",
      justifyContent: "space-between",
      columnGap: "8",
      rowGap: "2",
      paddingBlock: "4",
      paddingInline: "3",
      borderBlockStartWidth: "thin",
      borderBlockStartStyle: "solid",
      borderBlockStartColor: "border.default",
      _last: {
        borderBlockEndWidth: "thin",
        borderBlockEndStyle: "solid",
        borderBlockEndColor: "border.default",
      },
      _hover: { background: "surface.hover" },
      "&:has(:focus-visible)": { background: "focus.background" },
    },
    words: {
      display: "flex",
      flexDirection: "column",
      gap: "1",
      flexGrow: "1",
      flexBasis: "dialog",
      flexShrink: "1",
      minWidth: "0",
      maxWidth: "measure",
    },
    link: {
      color: "inherit",
      textDecorationLine: "none",
      _focusVisible: { ...focusLink, textDecorationLine: "underline" },
      // The whole entry leads where its title does.
      _after: { content: '""', position: "absolute", inset: "0" },
    },
    description: { textStyle: "interface.14", color: "text.muted" },
    // Its first line sits level with the title.
    aside: { display: "flex", alignItems: "center", minHeight: "6", alignSelf: "flex-start" },
  },
});
