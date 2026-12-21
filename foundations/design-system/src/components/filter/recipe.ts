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
    // One control, edged like the others, holding its parts.
    filter: {
      display: "inline-flex",
      alignItems: "stretch",
      height: "controlSmall",
      textStyle: "interface.13",
      color: "text.default",
      background: "surface.panel",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "border.control",
      borderRadius: "sm",
    },
    // The field and its values, which open a menu to change them.
    value: {
      ...part,
      gap: "1",
      paddingInline: "2",
      whiteSpace: "nowrap",
      // Its hover and focus fills follow the filter's rounded start.
      borderStartStartRadius: "sm",
      borderEndStartRadius: "sm",
      _focusVisible: { ...focusUnderline, ...focusTint },
      "span&": { cursor: "default", _hover: { background: "transparent" } },
    },
    field: { color: "text.muted" },
    remove: {
      ...part,
      justifyContent: "center",
      aspectRatio: "square",
      color: "text.muted",
      borderInlineStartWidth: "thin",
      borderInlineStartStyle: "solid",
      borderInlineStartColor: "border.default",
      _hover: { background: "surface.hover", color: "text.default" },
      borderStartEndRadius: "sm",
      borderEndEndRadius: "sm",
      _focusVisible: { ...withoutRing, ...focusTint },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "filter" | "value" | "field" | "remove">);
