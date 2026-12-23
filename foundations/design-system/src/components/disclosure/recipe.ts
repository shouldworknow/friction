import { defineSlotRecipe } from "@pandacss/dev";

import { focusTint, focusUnderline } from "../../theme/focus.ts";
import { reveal } from "../../theme/motion.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "root" | "trigger" | "icon" | "label" | "panel" | "detail";

export const disclosure = defineSlotRecipe({
  className: "disclosure",
  description: "Detail a person shows or hides in place, such as a step's evidence.",
  slots: ["root", "trigger", "icon", "label", "panel", "detail"],
  base: {
    root: { display: "flex", flexDirection: "column" },
    // Only its words and the chevron after them respond to the pointer.
    trigger: {
      display: "flex",
      alignItems: "center",
      alignSelf: "flex-start",
      gap: "1",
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
    // Points across while hidden, and down at the detail once shown, turning
    // as long as the detail takes to grow or shrink.
    icon: {
      display: "flex",
      color: "text.muted",
      transitionProperty: "transform",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
      transform: "rotate(-90deg)",
      "[data-panel-open] > &": { transform: "rotate(0deg)", transitionDuration: "normal" },
    },
    label: { "button:focus-visible > &": { ...focusUnderline, ...focusTint } },
    panel: reveal,
    // Lined up with the summary.
    detail: { paddingBlockEnd: "2" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
