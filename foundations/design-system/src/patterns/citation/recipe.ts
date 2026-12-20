import { defineSlotRecipe } from "@pandacss/dev";

import { currentItem } from "../../theme/current.ts";
import { focusTint, focusUnderline } from "../../theme/focus.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

export const citation = defineSlotRecipe({
  className: "citation",
  description: "A link from a statement to the Evidence that shows it, such as a step of a Run.",
  slots: ["root", "spoken"],
  base: {
    root: {
      paddingInline: "1",
      textStyle: "record.12",
      color: "text.muted",
      whiteSpace: "nowrap",
      textDecorationLine: "none",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "border.default",
      borderRadius: "sm",
      _hover: { color: "text.default", borderColor: "border.control" },
      // The Evidence shown beside the Finding.
      "&[aria-current=true]": {
        ...currentItem,
        color: "text.default",
        borderColor: "border.control",
      },
      _focusVisible: { ...focusUnderline, ...focusTint },
    },
    // The name in full, which assistive technologies read in place of the brief form.
    spoken: { srOnly: true },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "spoken">);
