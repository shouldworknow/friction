import { defineRecipe } from "@pandacss/dev";

import { currentItem } from "../../theme/current.ts";
import { focusTint, focusUnderline } from "../../theme/focus.ts";
import type { StrictRecipe } from "../../theme/strict.ts";

export const citation = defineRecipe({
  className: "citation",
  description: "A link from a statement to the evidence that shows it, such as a step of a run.",
  base: {
    paddingInline: "1",
    textStyle: "record.12",
    // A link's color, framed rather than underlined so it reads apart from the words it follows.
    color: "link.text",
    whiteSpace: "nowrap",
    textDecorationLine: "none",
    borderWidth: "thin",
    borderStyle: "solid",
    borderColor: "border.default",
    borderRadius: "sm",
    transitionProperty: "background-color, border-color",
    transitionDuration: "fast",
    transitionTimingFunction: "standard",
    _hover: { borderColor: "border.control" },
    // The evidence shown beside the statement.
    "&[aria-current=true]": { ...currentItem, borderColor: "border.control" },
    _focusVisible: { ...focusUnderline, ...focusTint },
  },
  staticCss: ["*"],
} satisfies StrictRecipe);
