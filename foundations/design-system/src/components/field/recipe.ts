import { defineSlotRecipe } from "@pandacss/dev";

import { focusField, focusUnderline } from "../../theme/focus.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type FieldSlot =
  | "root"
  | "label"
  | "description"
  | "error"
  | "errorIcon"
  | "input"
  | "group"
  | "groupInput"
  | "affix"
  | "actions"
  | "narrow";

// What a field says about itself, beneath its label or control.
const note = { textStyle: "interface.13", color: "text.muted" } as const;

// The edge and fill of what a person types into.
const box = {
  minHeight: "control",
  textStyle: "interface.14",
  color: "text.default",
  background: "surface.panel",
  borderWidth: "thin",
  borderStyle: "solid",
  borderColor: "border.control",
  borderRadius: "md",
  transitionProperty: "border-color, box-shadow",
  transitionDuration: "fast",
  transitionTimingFunction: "standard",
} as const;

export const field = defineSlotRecipe({
  className: "field",
  description: "A labelled control a person fills in, with a hint and an error when needed.",
  slots: [
    "root",
    "label",
    "description",
    "error",
    "errorIcon",
    "input",
    "group",
    "groupInput",
    "affix",
    "actions",
    "narrow",
  ],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "1" },
    label: { textStyle: "interface.14", fontWeight: "medium", color: "text.default" },
    description: note,
    error: { ...note, display: "flex", alignItems: "flex-start", gap: "1", color: "error.text" },
    // Keeps the icon on the first line of a message that wraps.
    errorIcon: { display: "flex", alignItems: "center", height: "line" },
    input: {
      ...box,
      width: "full",
      paddingBlock: "1",
      paddingInline: "2",
      _placeholder: { color: "text.muted" },
      "&:hover:not(:focus, :disabled, [data-invalid])": { borderColor: "border.hover" },
      "&[data-invalid]": { borderColor: "error.edge" },
      _focusVisible: focusField,
      _disabled: { cursor: "not-allowed", opacity: "disabled" },
      // A text area grows downwards only, and starts a few lines tall.
      "textarea&": { minHeight: "16", resize: "vertical" },
    },
    // An input with words inside its edge, such as a unit, which take focus
    // and errors with it.
    group: {
      ...box,
      display: "flex",
      alignItems: "center",
      width: "full",
      cursor: "text",
      "&:hover:not(:focus-within, [data-disabled], [data-invalid])": {
        borderColor: "border.hover",
      },
      "&[data-invalid]": { borderColor: "error.edge" },
      "&:has(input:focus-visible)": focusField,
      "&[data-disabled]": { cursor: "not-allowed", opacity: "disabled" },
    },
    groupInput: {
      flex: "1",
      minWidth: "0",
      alignSelf: "stretch",
      paddingInline: "2",
      color: "inherit",
      background: "transparent",
      borderStyle: "none",
      // The group shows focus.
      outlineStyle: "none",
      _placeholder: { color: "text.muted" },
      _disabled: { cursor: "not-allowed" },
      // Close to its words, so a prefix and the value read as one, such as an address.
      "[data-affix] + &": { paddingInlineStart: "1" },
      "&:has(+ [data-affix])": { paddingInlineEnd: "1" },
    },
    // Close to the input, which keeps its own padding on the other side.
    affix: {
      flexShrink: "0",
      color: "text.muted",
      whiteSpace: "nowrap",
      userSelect: "none",
      "&:first-child": { paddingInlineStart: "2" },
      "&:last-child": { paddingInlineEnd: "2" },
    },
    // A number's group, narrow enough that its unit stays near it.
    narrow: { maxWidth: "numberField" },
    // Plain buttons inside a group's edge, after the input, such as a secret
    // field's. Apart from each other and the edge, where forced colors draw
    // theirs. A disabled group dims them already, so they don't dim again.
    actions: {
      display: "flex",
      alignItems: "center",
      gap: "1",
      flexShrink: "0",
      paddingInlineEnd: "1",
      "[data-disabled] > &": { "& button": { opacity: "opaque" } },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<FieldSlot>);

type ChoiceSlot =
  | "group"
  | "legend"
  | "item"
  | "label"
  | "control"
  | "indicator"
  | "labelText"
  | "hint"
  | "thumb";

export const choice = defineSlotRecipe({
  className: "choice",
  description: "A checkbox, radio button or switch, with its label beside it.",
  slots: ["group", "legend", "item", "label", "control", "indicator", "labelText", "hint", "thumb"],
  base: {
    group: { display: "flex", flexDirection: "column", gap: "2", margin: "0", padding: "0" },
    legend: {
      padding: "0",
      textStyle: "interface.14",
      fontWeight: "medium",
      "[data-disabled] > &": { opacity: "disabled" },
    },
    item: {
      display: "flex",
      flexDirection: "column",
      gap: "1",
      _disabled: { opacity: "disabled" },
    },
    label: {
      display: "flex",
      alignItems: "center",
      gap: "2",
      // Only the control and its words respond to the pointer, not the space beside them.
      alignSelf: "flex-start",
      textStyle: "interface.14",
      color: "text.default",
      cursor: "pointer",
      _disabled: { cursor: "not-allowed" },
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
      "label:hover > &": {
        "&:not([data-checked], [data-indeterminate], [data-disabled])": {
          borderColor: "border.hover",
        },
      },
      // Partly checked, for a choice that covers others only some of which are.
      "&:is([data-checked], [data-indeterminate])": {
        background: "choice.checked",
        borderColor: "choice.checked",
      },
    },
    indicator: { display: "flex" },
    // Focus shows on the label, as on other controls.
    labelText: { "label:has(:focus-visible) > &": focusUnderline },
    // Hints sit beneath the label, past the control.
    hint: { ...note, paddingInlineStart: "6" },
    // A switch's thumb, edged in its own fill, which forced colors paint as text, so it shows there too.
    thumb: {
      width: "switchThumb",
      height: "switchThumb",
      borderRadius: "full",
      background: "border.control",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "border.control",
      transitionProperty: "margin-inline-start",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
      "&[data-checked]": {
        marginInlineStart: "switchTravel",
        background: "choice.onChecked",
        borderColor: "choice.onChecked",
        _highContrast: { borderWidth: "thumb" },
      },
    },
  },
  variants: {
    kind: {
      checkbox: { control: { borderRadius: "sm" } },
      // A ring with a dot when checked, lighter than a filled checkbox, since
      // one of a group is always chosen.
      radio: {
        control: {
          borderRadius: "full",
          "&[data-checked]": { color: "choice.checked", background: "surface.panel" },
        },
      },
      // A track whose thumb slides to the end when on.
      switch: {
        control: {
          justifyContent: "flex-start",
          width: "switchWidth",
          height: "switchHeight",
          paddingInline: "switchInset",
          borderRadius: "full",
        },
        // The hint sits under the label, past the control, whatever its width.
        item: {
          display: "grid",
          gridTemplateColumns: "auto 1fr",
          alignItems: "center",
          columnGap: "2",
          rowGap: "1",
        },
        label: { display: "contents" },
        labelText: {
          justifySelf: "start",
          cursor: "pointer",
          _disabled: { cursor: "not-allowed" },
        },
        hint: { gridColumn: "2", paddingInlineStart: "0" },
      },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<ChoiceSlot>);

/**
 * The parts of a select or combobox beside the field's own edge and focus:
 * what opens its options, and what it says when none match.
 */
export const select = defineSlotRecipe({
  className: "select",
  description:
    "The button of a select field, which shows its value and opens its options, and a combobox's.",
  slots: ["trigger", "value", "icon", "toggle", "empty"],
  base: {
    trigger: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "2",
      textAlign: "start",
      cursor: "pointer",
      _disabled: { cursor: "not-allowed" },
    },
    value: {
      minWidth: "0",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      "&[data-placeholder]": { color: "text.muted" },
    },
    icon: { display: "flex", flexShrink: "0", color: "text.muted" },
    // A combobox's button, inside its edge, which shows focus for both.
    toggle: {
      display: "flex",
      alignItems: "center",
      alignSelf: "stretch",
      flexShrink: "0",
      paddingInline: "2",
      color: "text.muted",
      background: "transparent",
      borderStyle: "none",
      cursor: "pointer",
      outlineStyle: "none",
      _disabled: { cursor: "not-allowed" },
    },
    // Stays in place while options match, to be announced once none do.
    empty: {
      textStyle: "interface.14",
      color: "text.muted",
      "&:not(:empty)": { paddingBlock: "1", paddingInline: "2" },
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"trigger" | "value" | "icon" | "toggle" | "empty">);
