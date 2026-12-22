import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "root" | "spoken";

/** A keyboard shortcut's keys, quiet beside what they do, in one chip, like code. */
export const shortcut = defineSlotRecipe({
  className: "shortcut",
  description: "A keyboard shortcut's keys, such as ⌘K.",
  slots: ["root", "spoken"],
  base: {
    root: {
      textStyle: "record.12",
      color: "text.muted",
      paddingInline: "1",
      background: "surface.sunken",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "border.default",
      borderRadius: "sm",
      whiteSpace: "nowrap",
    },
    // The shortcut in words, for assistive technologies, which would read its symbols out.
    spoken: { srOnly: true },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
