import { defineLayerStyles, defineSemanticTokens } from "@pandacss/dev";

/** Shadows for raised materials. Stronger in dark, where shadows barely show. */
export const shadows = defineSemanticTokens.shadows({
  popover: {
    description: "Lifts a popover, menu or tooltip off the page.",
    value: {
      base: "0 4px 12px oklch(0.2 0 0 / 0.12), 0 1px 2px oklch(0.2 0 0 / 0.08)",
      _dark: "0 4px 12px oklch(0 0 0 / 0.5), 0 1px 2px oklch(0 0 0 / 0.4)",
    },
  },
  control: {
    description: "Lifts a button, or a selected segment, a little off what it sits on.",
    value: {
      base: "0 1px 2px oklch(0.2 0 0 / 0.06)",
      _dark: "0 1px 2px oklch(0 0 0 / 0.4)",
    },
  },
  modal: {
    description: "Lifts a dialog above everything else.",
    value: {
      base: "0 16px 48px oklch(0.2 0 0 / 0.18), 0 2px 6px oklch(0.2 0 0 / 0.1)",
      _dark: "0 16px 48px oklch(0 0 0 / 0.6), 0 2px 6px oklch(0 0 0 / 0.5)",
    },
  },
});

/** How much a backdrop dims the page. More in dark, where dimming shows less. */
export const opacities = defineSemanticTokens.opacity({
  backdrop: { value: { base: "0.2", _dark: "0.6" } },
});

// The material every panel, popover and modal shares.
const material = {
  background: "surface.panel",
  color: "text.default",
  borderWidth: "thin",
  borderStyle: "solid",
  borderColor: "border.default",
  borderRadius: "lg",
} as const;

/** The named materials: the page, a panel, a popover and a modal. */
export const materials = defineLayerStyles({
  page: { value: { background: "surface.page", color: "text.default" } },
  panel: { value: material },
  popover: { value: { ...material, background: "surface.raised", boxShadow: "popover" } },
  modal: {
    value: { ...material, background: "surface.raised", boxShadow: "modal", borderRadius: "xl" },
  },
});
