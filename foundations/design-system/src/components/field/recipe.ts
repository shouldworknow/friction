import { defineSlotRecipe } from "@pandacss/dev";

import { focusField, focusUnderline } from "../../theme/focus.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type FieldSlot = "root" | "label" | "description" | "error" | "input";

// What a field says about itself, beneath its label or control.
const note = { textStyle: "interface.13", color: "text.muted" } as const;

export const field = defineSlotRecipe({
  className: "field",
  description: "A labelled control a person fills in, with a hint and an error when needed.",
  slots: ["root", "label", "description", "error", "input"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "1" },
    label: { textStyle: "interface.14", fontWeight: "medium", color: "text.default" },
    description: note,
    error: { ...note, display: "flex", alignItems: "center", gap: "1", color: "error.text" },
    input: {
      width: "full",
      minHeight: "control",
      paddingBlock: "1",
      paddingInline: "2",
      textStyle: "interface.14",
      color: "text.default",
      background: "surface.panel",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "border.control",
      borderRadius: "sm",
      transitionProperty: "border-color, box-shadow",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
      _placeholder: { color: "text.muted" },
      "&[data-invalid]": { borderColor: "error.edge" },
      _focusVisible: focusField,
      _disabled: { cursor: "not-allowed", opacity: "disabled" },
      // A text area grows downwards only, and starts a few lines tall.
      "textarea&": { minHeight: "16", resize: "vertical" },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<FieldSlot>);

type ChoiceSlot = "group" | "legend" | "item" | "label" | "control" | "indicator" | "text";

export const choice = defineSlotRecipe({
  className: "choice",
  description: "A checkbox or radio button, with its label beside it.",
  slots: ["group", "legend", "item", "label", "control", "indicator", "text"],
  base: {
    group: { display: "flex", flexDirection: "column", gap: "2", margin: "0", padding: "0" },
    legend: { padding: "0", textStyle: "interface.14", fontWeight: "medium" },
    item: { display: "flex", flexDirection: "column", gap: "1" },
    label: {
      display: "flex",
      alignItems: "center",
      gap: "2",
      textStyle: "interface.14",
      color: "text.default",
      cursor: "pointer",
      // Focus shows on the label, as on other controls.
      "&:has(:focus-visible) > span:last-child": focusUnderline,
      "&:has([data-disabled])": { cursor: "not-allowed", opacity: "disabled" },
    },
    control: {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: "0",
      width: "4",
      height: "4",
      padding: "0",
      color: "choice.onChecked",
      background: "surface.panel",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "border.control",
      // The label shows focus instead, outlined with forced colors.
      _focusVisible: { outlineStyle: "none" },
      "&[data-checked]": { background: "choice.checked", borderColor: "choice.checked" },
    },
    indicator: { display: "flex" },
    // Hints sit beneath the label, past the control.
    text: { ...note, paddingInlineStart: "6" },
  },
  variants: {
    kind: {
      checkbox: { control: { borderRadius: "sm" } },
      radio: { control: { borderRadius: "full" } },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<ChoiceSlot>);
