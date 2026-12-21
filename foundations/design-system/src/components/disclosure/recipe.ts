import { defineSlotRecipe } from "@pandacss/dev";

import { focusTint, focusUnderline } from "../../theme/focus.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "root" | "trigger" | "icon" | "label" | "panel";

export const disclosure = defineSlotRecipe({
  className: "disclosure",
  description: "Detail a person shows or hides in place, such as a Step's Evidence.",
  slots: ["root", "trigger", "icon", "label", "panel"],
  base: {
    root: { display: "flex", flexDirection: "column" },
    // Only the chevron and its words respond to the pointer, as on a checkbox.
    trigger: {
      display: "flex",
      alignItems: "center",
      alignSelf: "flex-start",
      gap: "2",
      minHeight: "control",
      padding: "0",
      textStyle: "interface.14",
      fontWeight: "medium",
      color: "text.default",
      background: "transparent",
      borderStyle: "none",
      cursor: "pointer",
      textAlign: "start",
      // Its label shows focus, with a ring of its own in forced colors.
      _focusVisible: { outlineStyle: "none" },
    },
    // Points at the detail: across while hidden, down once shown.
    icon: {
      display: "flex",
      color: "text.muted",
      transitionProperty: "transform",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
      "[data-panel-open] > &": { transform: "rotate(90deg)" },
    },
    label: { "button:focus-visible > &": { ...focusUnderline, ...focusTint } },
    // Lined up with the label, past the chevron.
    panel: { paddingInlineStart: "6", paddingBlockEnd: "2" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
