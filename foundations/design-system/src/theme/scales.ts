import { defineTokens } from "@pandacss/dev";

// A 4px scale shared by spacing and sizes.
const space = {
  0: { value: "0" },
  1: { value: "0.25rem" },
  2: { value: "0.5rem" },
  3: { value: "0.75rem" },
  4: { value: "1rem" },
  5: { value: "1.25rem" },
  6: { value: "1.5rem" },
  8: { value: "2rem" },
  10: { value: "2.5rem" },
  12: { value: "3rem" },
  16: { value: "4rem" },
};

/** Space, sizes, shapes and motion. */
export const scales = defineTokens({
  spacing: space,
  sizes: {
    ...space,
    // A comfortable measure for Reading text.
    measure: { value: "38rem" },
    // WCAG 2.2 minimum target size, and the size most controls use.
    targetMin: { value: "1.5rem" },
    control: { value: "2rem" },
  },
  radii: {
    none: { value: "0" },
    sm: { value: "3px" },
    md: { value: "4px" },
  },
  borderWidths: {
    thin: { value: "1px" },
    focus: { value: "2px" },
  },
  opacity: {
    // Fades a control that isn't available, in forced colors too.
    disabled: { value: "0.5" },
  },
  durations: {
    fast: { value: "100ms" },
    normal: { value: "160ms" },
  },
  easings: {
    standard: { value: "cubic-bezier(0.2, 0, 0, 1)" },
  },
});
