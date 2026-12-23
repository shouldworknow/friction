import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "root" | "keys" | "key" | "spoken";

/** A keyboard shortcut's keys: plain beside what they do, on a cap in the list of shortcuts. */
export const shortcut = defineSlotRecipe({
  className: "shortcut",
  description: "A keyboard shortcut's keys, such as ⌘K, plain beside what they do.",
  slots: ["root", "keys", "key", "spoken"],
  base: {
    root: { display: "inline-flex", verticalAlign: "middle" },
    // Each key as tall as the line, so a drawn symbol sits level with a letter.
    keys: {
      display: "inline-flex",
      alignItems: "stretch",
      gap: "1",
      whiteSpace: "nowrap",
      color: "text.muted",
    },
    // Set in the interface's type rather than code's, whose symbols few fonts
    // have; the symbols are drawn instead.
    key: {
      display: "inline-flex",
      alignItems: "center",
      textStyle: "interface.12",
      // Forward delete, drawn as backspace facing the other way.
      "&[data-mirrored] > svg": { transform: "scaleX(-1)" },
    },
    // The shortcut in words, for assistive technologies, which would read its symbols out.
    spoken: { srOnly: true },
  },
  variants: {
    // In the list of shortcuts, the keys share one cap, which reads as one
    // shortcut among the others.
    capped: {
      true: {
        keys: {
          height: "5",
          paddingInline: "1",
          background: "surface.sunken",
          borderWidth: "thin",
          borderStyle: "solid",
          borderColor: "border.default",
          borderRadius: "sm",
        },
        key: { fontWeight: "medium" },
      },
    },
    // While it doesn't work, such as a single key a person turned off.
    off: { true: { keys: { opacity: "disabled" } } },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
