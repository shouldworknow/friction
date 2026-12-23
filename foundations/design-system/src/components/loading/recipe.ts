import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

export const loading = defineSlotRecipe({
  className: "loading",
  description: "Says that a view is loading, once it takes long enough to notice.",
  slots: ["root", "icon"],
  base: {
    // Centered in the view it stands in for, like an empty one.
    root: {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "2",
      paddingBlock: "12",
      paddingInline: "4",
      textStyle: "interface.14",
      color: "text.muted",
    },
    icon: { display: "flex", animation: "loading" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "icon">);

type SkeletonSlot = "root" | "label" | "row" | "title" | "detail";

// A placeholder's bar. Forced colors drop fills but paint every border, so
// its edge, transparent otherwise, shows it there.
const bar = {
  display: "block",
  borderRadius: "sm",
  background: "surface.placeholder",
  borderWidth: "thin",
  borderStyle: "solid",
  borderColor: "transparent",
} as const;

export const skeleton = defineSlotRecipe({
  className: "skeleton",
  description:
    "Stands in for a list while it loads, in its shape, so nothing jumps when it arrives.",
  slots: ["root", "label", "row", "title", "detail"],
  base: {
    root: { display: "flex", flexDirection: "column", animation: "skeleton" },
    label: { srOnly: true },
    // Rows of a list, divided like one.
    row: {
      display: "flex",
      flexDirection: "column",
      gap: "2",
      paddingBlock: "3",
      "& + &": {
        borderBlockStartWidth: "thin",
        borderBlockStartStyle: "solid",
        borderBlockStartColor: "border.default",
      },
    },
    // Names of different lengths, as real ones are.
    title: {
      ...bar,
      height: "3",
      width: "2/3",
      "[data-row]:nth-of-type(3n + 2) > &": { width: "1/2" },
      "[data-row]:nth-of-type(3n + 3) > &": { width: "3/4" },
    },
    detail: { ...bar, height: "2", width: "1/3" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<SkeletonSlot>);
