import { focusBar, focusTint, focusUnderline, withoutRing } from "../../theme/focus.ts";
import { defineStrictSlotRecipe } from "../../theme/strict.ts";

const pressablePart = {
  display: "inline-flex",
  alignItems: "center",
  padding: "0",
  font: "inherit",
  color: "inherit",
  background: "transparent",
  borderStyle: "none",
  cursor: "pointer",
  _hover: { backgroundColor: "surface.hover" },
} as const;

export const filterBar = defineStrictSlotRecipe({
  className: "filter-bar",
  description: "Filters that narrow a list, and the means to add, change and clear them.",
  slots: ["root", "filter", "value", "icon", "field", "remove"],
  base: {
    root: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2" },
    filter: {
      display: "inline-flex",
      alignItems: "stretch",
      height: "controlSmall",
      textStyle: "interface.13",
      color: "text.default",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "border.default",
      borderRadius: "md",
      background: "surface.sunken",
    },
    value: {
      ...pressablePart,
      gap: "1",
      paddingInlineStart: "2",
      paddingInlineEnd: "1",
      fontWeight: "medium",
      whiteSpace: "nowrap",
      borderStartStartRadius: "md",
      borderEndStartRadius: "md",
      _focusVisible: { ...focusUnderline, ...focusTint },
      "& > svg": { color: "text.muted" },
      "span&": { cursor: "default", _hover: { backgroundColor: "transparent" } },
    },
    field: { color: "text.muted", fontWeight: "regular" },
    icon: { display: "inline-flex", color: "text.muted" },
    remove: {
      ...pressablePart,
      justifyContent: "center",
      minWidth: "targetMin",
      color: "text.muted",
      _hover: { backgroundColor: "surface.hover", color: "text.default" },
      borderStartEndRadius: "md",
      borderEndEndRadius: "md",
      _focusVisible: { ...withoutRing, ...focusTint, ...focusBar },
    },
  },
});
