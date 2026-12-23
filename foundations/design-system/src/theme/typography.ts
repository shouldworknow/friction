import { defineTextStyles, defineTokens } from "@pandacss/dev";

/** The type tokens the text styles combine. */
export const typography = defineTokens({
  fonts: {
    sans: { value: "'IBM Plex Sans', ui-sans-serif, system-ui, sans-serif" },
    mono: { value: "'IBM Plex Mono', ui-monospace, monospace" },
  },
  // Named by their size in pixels, like the text styles that use them.
  fontSizes: {
    12: { value: "0.75rem" },
    13: { value: "0.8125rem" },
    14: { value: "0.875rem" },
    16: { value: "1rem" },
    20: { value: "1.25rem" },
    25: { value: "1.5625rem" },
  },
  fontWeights: {
    regular: { value: "400" },
    medium: { value: "500" },
  },
  lineHeights: {
    tight: { value: "1.25" },
    interface: { value: "1.45" },
    reading: { value: "1.65" },
  },
  letterSpacings: {
    tight: { value: "-0.01em" },
  },
});

/** Text styles, named by role and size in pixels, such as `interface.14`. */
export const textStyles = defineTextStyles({
  // What names something, such as a control, a field, a group or a key, in a medium weight.
  label: {
    12: {
      value: { fontFamily: "sans", fontSize: "12", fontWeight: "medium", lineHeight: "interface" },
    },
    13: {
      value: { fontFamily: "sans", fontSize: "13", fontWeight: "medium", lineHeight: "interface" },
    },
    14: {
      value: { fontFamily: "sans", fontSize: "14", fontWeight: "medium", lineHeight: "interface" },
    },
  },
  interface: {
    // Quiet small text, such as a table's column headers.
    12: {
      value: { fontFamily: "sans", fontSize: "12", fontWeight: "regular", lineHeight: "interface" },
    },
    13: {
      value: {
        fontFamily: "sans",
        fontSize: "13",
        fontWeight: "regular",
        lineHeight: "interface",
      },
    },
    14: {
      value: {
        fontFamily: "sans",
        fontSize: "14",
        fontWeight: "regular",
        lineHeight: "interface",
      },
    },
    // A launcher's field, such as the command palette's.
    16: {
      value: {
        fontFamily: "sans",
        fontSize: "16",
        fontWeight: "regular",
        lineHeight: "interface",
      },
    },
  },
  reading: {
    16: {
      value: {
        fontFamily: "sans",
        fontSize: "16",
        fontWeight: "regular",
        lineHeight: "reading",
      },
    },
  },
  // Titles a page, a section or a finding, in reading's sizes.
  heading: {
    16: {
      value: { fontFamily: "sans", fontSize: "16", fontWeight: "medium", lineHeight: "reading" },
    },
    20: {
      value: {
        fontFamily: "sans",
        fontSize: "20",
        fontWeight: "medium",
        lineHeight: "tight",
        letterSpacing: "tight",
      },
    },
    25: {
      value: {
        fontFamily: "sans",
        fontSize: "25",
        fontWeight: "medium",
        lineHeight: "tight",
        letterSpacing: "tight",
      },
    },
  },
  record: {
    12: {
      value: {
        fontFamily: "mono",
        fontSize: "12",
        fontWeight: "regular",
        lineHeight: "interface",
      },
    },
    13: {
      value: {
        fontFamily: "mono",
        fontSize: "13",
        fontWeight: "regular",
        lineHeight: "interface",
      },
    },
  },
});
