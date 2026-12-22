import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "root" | "keys" | "key" | "spoken";

/** A keyboard shortcut's keys, quiet beside what they do, each on a cap of its own. */
export const shortcut = defineSlotRecipe({
  className: "shortcut",
  description: "A keyboard shortcut's keys, such as ⌘ K, each on its own cap.",
  slots: ["root", "keys", "key", "spoken"],
  base: {
    root: { display: "inline-flex", verticalAlign: "middle" },
    keys: { display: "inline-flex", alignItems: "center", gap: "1", whiteSpace: "nowrap" },
    // Set in the interface's type rather than code's, whose symbols few fonts
    // have; the symbols are drawn instead.
    key: {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      minWidth: "5",
      height: "5",
      paddingInline: "1",
      textStyle: "interface.12",
      fontWeight: "medium",
      color: "text.muted",
      background: "surface.sunken",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "border.default",
      borderRadius: "sm",
      // A drawn symbol's cap is square, like a letter's.
      "&:has(> svg)": { paddingInline: "0" },
      // Forward delete, drawn as backspace facing the other way.
      "&[data-mirrored] > svg": { transform: "scaleX(-1)" },
    },
    // The shortcut in words, for assistive technologies, which would read its symbols out.
    spoken: { srOnly: true },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
