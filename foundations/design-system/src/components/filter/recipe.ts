import { defineSlotRecipe } from "@pandacss/dev";

import { focusBar, focusTint, focusUnderline, withoutRing } from "../../theme/focus.ts";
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
  // A shade of what the filter sits on, which a raised surface's own gray
  // would hide in dark.
  _hover: { backgroundColor: "text.default/6" },
} as const;

export const filterBar = defineSlotRecipe({
  className: "filter-bar",
  description: "Filters that narrow a list, and the means to add, change and clear them.",
  slots: ["root", "filter", "value", "icon", "field", "remove"],
  base: {
    root: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2" },
    // A quiet chip, edged like a panel rather than a control, so the filters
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
      borderRadius: "md",
      background: "surface.sunken",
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
      borderStartStartRadius: "md",
      borderEndStartRadius: "md",
      _focusVisible: { ...focusUnderline, ...focusTint },
      // Says it opens a menu, as a menu's trigger does, without competing with the values.
      "& > svg": { color: "text.muted" },
      "span&": { cursor: "default", _hover: { backgroundColor: "transparent" } },
    },
    field: { color: "text.muted", fontWeight: "regular" },
    // Its field's icon, quiet like the field's name.
    icon: { display: "inline-flex", color: "text.muted" },
    // Within the chip, after its values, without a line between.
    remove: {
      ...part,
      justifyContent: "center",
      minWidth: "targetMin",
      color: "text.muted",
      _hover: { backgroundColor: "text.default/6", color: "text.default" },
      borderStartEndRadius: "md",
      borderEndEndRadius: "md",
      // An icon has no text to underline, so a bar beneath it stands in.
      _focusVisible: { ...withoutRing, ...focusTint, ...focusBar },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "filter" | "value" | "icon" | "field" | "remove">);
