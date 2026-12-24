import { focusField, focusUnderline } from "../../theme/focus.ts";
import { defineStrictSlotRecipe } from "../../theme/strict.ts";

const note = { textStyle: "interface.13", color: "text.muted" } as const;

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

export const field = defineStrictSlotRecipe({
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
    label: { textStyle: "label.14", color: "text.default" },
    description: note,
    error: { ...note, display: "flex", alignItems: "flex-start", gap: "1", color: "error.text" },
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
      "textarea&": { minHeight: "16", resize: "vertical" },
    },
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
      "[data-affix] + &": { paddingInlineStart: "1" },
      "&:has(+ [data-affix])": { paddingInlineEnd: "1" },
    },
    affix: {
      flexShrink: "0",
      color: "text.muted",
      whiteSpace: "nowrap",
      userSelect: "none",
      "&:first-child": { paddingInlineStart: "2" },
      "&:last-child": { paddingInlineEnd: "2" },
    },
    narrow: { maxWidth: "numberField" },
    actions: {
      display: "flex",
      alignItems: "center",
      gap: "1",
      flexShrink: "0",
      paddingInlineEnd: "1",
      // A disabled group fades them already.
      "[data-disabled] > &": { "& button": { opacity: "opaque" } },
    },
  },
});

export const choice = defineStrictSlotRecipe({
  className: "choice",
  description: "A checkbox, radio button or switch, with its label beside it.",
  slots: ["group", "legend", "item", "label", "control", "indicator", "labelText", "hint", "thumb"],
  base: {
    group: { display: "flex", flexDirection: "column", gap: "2", margin: "0", padding: "0" },
    legend: {
      padding: "0",
      textStyle: "label.14",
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
      alignSelf: "flex-start",
      textStyle: "interface.14",
      color: "text.default",
      cursor: "pointer",
      _disabled: { cursor: "not-allowed" },
      // Only one option is unavailable: its hint, which says why, stays readable.
      "&:not([data-disabled]):has(> [data-disabled])": {
        cursor: "not-allowed",
        opacity: "disabled",
      },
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
      // The label shows focus instead.
      _focusVisible: { outlineStyle: "none" },
      "label:hover > &": {
        "&:not([data-checked], [data-indeterminate], [data-disabled])": {
          borderColor: "border.hover",
        },
      },
      "&:is([data-checked], [data-indeterminate])": {
        background: "choice.checked",
        borderColor: "choice.checked",
      },
    },
    indicator: { display: "flex" },
    labelText: { "label:has(:focus-visible) > &": focusUnderline },
    hint: { ...note, paddingInlineStart: "6" },
    // Forced colors drop its fill but paint its edge.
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
      radio: {
        control: {
          borderRadius: "full",
          "&[data-checked]": { color: "choice.checked", background: "surface.panel" },
        },
      },
      switch: {
        control: {
          justifyContent: "flex-start",
          width: "switchWidth",
          height: "switchHeight",
          paddingInline: "switchInset",
          borderRadius: "full",
        },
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
});

export const select = defineStrictSlotRecipe({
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
      // The group shows focus.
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
});
