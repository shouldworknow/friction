import { defineSemanticTokens } from "@pandacss/dev";

/** Shadows for raised materials. Stronger in dark, where shadows barely show. */
export const shadows = defineSemanticTokens.shadows({
  popover: {
    description: "Lifts a popover, menu or tooltip off the page.",
    value: {
      base: "0 4px 12px oklch(0.2 0 0 / 0.12), 0 1px 2px oklch(0.2 0 0 / 0.08)",
      _dark: "0 4px 12px oklch(0 0 0 / 0.5), 0 1px 2px oklch(0 0 0 / 0.4)",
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
