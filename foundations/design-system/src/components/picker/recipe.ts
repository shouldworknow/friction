import { focusTint, focusUnderline, withoutRing } from "../../theme/focus.ts";
import { defineStrictSlotRecipe } from "../../theme/strict.ts";

const shortened = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } as const;

export const picker = defineStrictSlotRecipe({
  className: "picker",
  description: "Finds one thing among many in a dialog, to go to it.",
  slots: [
    "root",
    "search",
    "searchIcon",
    "results",
    "content",
    "list",
    "loading",
    "message",
    "link",
    "words",
    "title",
    "description",
    "trailing",
  ],
  base: {
    // Reaches the dialog's edges, so what scrolls is cut off there rather than in a box of its own.
    root: {
      display: "flex",
      flexDirection: "column",
      gap: "2",
      marginInline: "-5",
      marginBlockEnd: "-5",
    },
    search: { paddingInline: "5" },
    searchIcon: { display: "flex", marginInlineEnd: "1" },
    results: { display: "flex", flexDirection: "column", height: "pickerResults" },
    content: { paddingInline: "2", paddingBlockEnd: "2" },
    list: { margin: "0", padding: "0", listStyle: "none" },
    loading: { paddingInline: "3" },
    // Stays in place while something matches, to be announced once nothing does.
    message: {
      textStyle: "interface.14",
      color: "text.muted",
      "&:not(:empty)": { padding: "3" },
    },
    link: {
      display: "flex",
      alignItems: "center",
      gap: "3",
      paddingBlock: "2",
      paddingInline: "3",
      borderRadius: "sm",
      color: "text.muted",
      textDecorationLine: "none",
      _hover: { background: "surface.hover" },
      // Inside, where the list's edges can't cut it off.
      _focusVisible: { ...withoutRing, ...focusTint, outlineOffset: "focus.inset" },
    },
    words: { display: "flex", flexDirection: "column", flex: "1", minWidth: "0" },
    title: {
      ...shortened,
      textStyle: "label.14",
      color: "text.default",
      // The item shows the outline that forced colors restore.
      "a:focus-visible &": { ...focusUnderline, _highContrast: { outlineStyle: "none" } },
    },
    description: { ...shortened, textStyle: "interface.13" },
    trailing: { display: "flex", alignItems: "center", gap: "3", flexShrink: "0" },
  },
});
