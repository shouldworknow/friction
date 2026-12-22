import { defineSlotRecipe } from "@pandacss/dev";

import { focusTint, focusUnderline, withoutRing } from "../../theme/focus.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

// A part of a filter that can be pressed, inside the filter's edge.
const part = {
  display: "inline-flex",
  alignItems: "center",
  padding: "0",
  font: "inherit",
  color: "inherit",
  background: "transparent",
  borderStyle: "none",
  cursor: "pointer",
  _hover: { background: "surface.hover" },
} as const;

export const filterBar = defineSlotRecipe({
  className: "filter-bar",
  description: "Filters that narrow a list, and the means to add, change and clear them.",
  slots: ["root", "filter", "value", "field", "remove"],
  base: {
    root: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2" },
    // A quiet pill, edged like a panel rather than a control, so the filters
    // read as part of the list they narrow.
    filter: {
      display: "inline-flex",
      alignItems: "stretch",
      height: "controlSmall",
      textStyle: "interface.13",
      color: "text.default",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "border.default",
      borderRadius: "sm",
    },
    // The field and its values, which open a menu to change them.
    value: {
      ...part,
      gap: "1",
      paddingInlineStart: "2",
      paddingInlineEnd: "1",
      fontWeight: "medium",
      whiteSpace: "nowrap",
      // Its hover and focus fills follow the filter's rounded start.
      borderStartStartRadius: "sm",
      borderEndStartRadius: "sm",
      _focusVisible: { ...focusUnderline, ...focusTint },
      "span&": { cursor: "default", _hover: { background: "transparent" } },
    },
    field: { color: "text.muted", fontWeight: "regular" },
    // Within the pill, after its values, without a line between.
    remove: {
      ...part,
      justifyContent: "center",
      minWidth: "targetMin",
      color: "text.muted",
      _hover: { background: "surface.hover", color: "text.default" },
      borderStartEndRadius: "sm",
      borderEndEndRadius: "sm",
      _focusVisible: { ...withoutRing, ...focusTint },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "filter" | "value" | "field" | "remove">);
