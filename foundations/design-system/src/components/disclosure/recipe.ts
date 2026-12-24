import { focusTint, focusUnderline } from "../../theme/focus.ts";
import { reveal } from "../../theme/motion.ts";
import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const disclosure = defineStrictSlotRecipe({
  className: "disclosure",
  description: "Detail a person shows or hides in place, such as a step's evidence.",
  slots: ["root", "trigger", "icon", "label", "panel", "detail"],
  base: {
    root: { display: "flex", flexDirection: "column" },
    trigger: {
      display: "flex",
      alignItems: "center",
      alignSelf: "flex-start",
      gap: "1",
      minHeight: "control",
      padding: "0",
      textStyle: "label.14",
      color: "text.default",
      background: "transparent",
      borderStyle: "none",
      cursor: "pointer",
      textAlign: "start",
      // Its label shows focus instead.
      _focusVisible: { outlineStyle: "none" },
    },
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
    detail: { paddingBlockEnd: "2" },
  },
});
