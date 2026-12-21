import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "root" | "spoken";

/** A keyboard shortcut's keys, quiet beside what they do. */
export const shortcut = defineSlotRecipe({
  className: "shortcut",
  description: "A keyboard shortcut's keys, such as ⌘K.",
  slots: ["root", "spoken"],
  base: {
    root: {
      fontFamily: "inherit",
      textStyle: "interface.12",
      color: "text.muted",
      whiteSpace: "nowrap",
    },
    // The shortcut in words, for assistive technologies, which would read its symbols out.
    spoken: { srOnly: true },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
