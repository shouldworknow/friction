import { defineSlotRecipe } from "@pandacss/dev";

import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "root" | "icon" | "title" | "description" | "action" | "detail" | "report";

export const empty = defineSlotRecipe({
  className: "empty",
  description: "Stands in for a view with nothing to show: nothing yet, or because of an error.",
  slots: ["root", "icon", "title", "description", "action", "detail", "report"],
  base: {
    // Centered in the view it stands in for, and quiet.
    root: {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "1",
      maxWidth: "measure",
      marginInline: "auto",
      paddingBlock: "12",
      paddingInline: "4",
      textAlign: "center",
    },
    icon: { display: "flex", marginBlockEnd: "2", color: "text.muted" },
    title: { margin: "0", textStyle: "interface.14", fontWeight: "medium", color: "text.default" },
    description: { margin: "0", textStyle: "interface.14", color: "text.muted" },
    action: { marginBlockStart: "3" },
    // Technical detail, for a report, set apart beneath.
    detail: { alignSelf: "stretch", marginBlockStart: "6", textAlign: "start" },
    // The detail, with the button that copies it at the end of its first line.
    report: {
      display: "grid",
      gridTemplateColumns: "1fr auto",
      alignItems: "start",
      gap: "2",
      overflowWrap: "anywhere",
    },
  },
  variants: {
    // An error marks its icon, which says what kind of view it is.
    tone: { quiet: {}, error: { icon: { color: "error.text" } } },
  },
  defaultVariants: { tone: "quiet" as const },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
