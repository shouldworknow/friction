import { definePreset } from "@pandacss/dev";

import { colors } from "./tokens/colors.ts";
import { semanticColors } from "./tokens/semantic-colors.ts";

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

// The material every panel, popover and modal shares.
const material = {
  background: "surface.panel",
  color: "text.default",
  borderWidth: "thin",
  borderStyle: "solid",
  borderColor: "border.default",
  borderRadius: "md",
} as const;

/**
 * Where the light theme's CSS variables are defined. Includes
 * `[data-theme=light]`, so a light section inside a dark page works the same
 * way as a dark section inside a light page. Use it as `cssVarRoot` wherever
 * the preset is used.
 */
export const cssVarRoot = ":where(:root, :host, [data-theme=light])";

/**
 * Friction's design tokens, themes and materials. Use it with
 * `@pandacss/preset-base` and without Panda's default palette, so only these
 * tokens are available.
 */
export const friction = definePreset({
  name: "@friction/design-system",
  conditions: {
    extend: {
      // Follow the system setting unless a data-theme attribute overrides it.
      light: {
        "[data-theme=light] &": "@slot",
        "@media (prefers-color-scheme: light)": { ":root:not([data-theme=dark]) &": "@slot" },
      },
      dark: {
        "[data-theme=dark] &": "@slot",
        "@media (prefers-color-scheme: dark)": { ":root:not([data-theme=light]) &": "@slot" },
      },
    },
  },
  theme: {
    tokens: {
      colors,
      fonts: {
        sans: { value: "'IBM Plex Sans', ui-sans-serif, system-ui, sans-serif" },
        mono: { value: "'IBM Plex Mono', ui-monospace, monospace" },
      },
      fontSizes: {
        xs: { value: "0.75rem" },
        sm: { value: "0.8125rem" },
        md: { value: "0.875rem" },
        lg: { value: "1rem" },
        xl: { value: "1.25rem" },
        "2xl": { value: "1.5625rem" },
      },
      fontWeights: {
        regular: { value: "400" },
        medium: { value: "500" },
        semibold: { value: "600" },
      },
      lineHeights: {
        tight: { value: "1.25" },
        interface: { value: "1.45" },
        reading: { value: "1.65" },
      },
      letterSpacings: {
        tight: { value: "-0.01em" },
      },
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
      durations: {
        fast: { value: "100ms" },
        normal: { value: "160ms" },
      },
      easings: {
        standard: { value: "cubic-bezier(0.2, 0, 0, 1)" },
      },
    },
    semanticTokens: {
      colors: semanticColors,
      shadows: {
        popover: {
          value: {
            base: "0 4px 12px oklch(0.2 0 0 / 0.12), 0 1px 2px oklch(0.2 0 0 / 0.08)",
            _dark: "0 4px 12px oklch(0 0 0 / 0.5), 0 1px 2px oklch(0 0 0 / 0.4)",
          },
        },
        modal: {
          value: {
            base: "0 16px 48px oklch(0.2 0 0 / 0.18), 0 2px 6px oklch(0.2 0 0 / 0.1)",
            _dark: "0 16px 48px oklch(0 0 0 / 0.6), 0 2px 6px oklch(0 0 0 / 0.5)",
          },
        },
      },
    },
    textStyles: {
      interface: {
        xs: {
          value: {
            fontFamily: "sans",
            fontSize: "xs",
            fontWeight: "medium",
            lineHeight: "interface",
          },
        },
        sm: {
          value: {
            fontFamily: "sans",
            fontSize: "sm",
            fontWeight: "regular",
            lineHeight: "interface",
          },
        },
        md: {
          value: {
            fontFamily: "sans",
            fontSize: "md",
            fontWeight: "regular",
            lineHeight: "interface",
          },
        },
      },
      reading: {
        md: {
          value: {
            fontFamily: "sans",
            fontSize: "lg",
            fontWeight: "regular",
            lineHeight: "reading",
          },
        },
        lg: {
          value: {
            fontFamily: "sans",
            fontSize: "xl",
            fontWeight: "medium",
            lineHeight: "tight",
            letterSpacing: "tight",
          },
        },
        xl: {
          value: {
            fontFamily: "sans",
            fontSize: "2xl",
            fontWeight: "medium",
            lineHeight: "tight",
            letterSpacing: "tight",
          },
        },
      },
      record: {
        sm: {
          value: {
            fontFamily: "mono",
            fontSize: "xs",
            fontWeight: "regular",
            lineHeight: "interface",
          },
        },
        md: {
          value: {
            fontFamily: "mono",
            fontSize: "sm",
            fontWeight: "regular",
            lineHeight: "interface",
          },
        },
      },
    },
    layerStyles: {
      page: { value: { background: "surface.page", color: "text.default" } },
      panel: { value: material },
      popover: { value: { ...material, background: "surface.raised", boxShadow: "popover" } },
      modal: { value: { ...material, background: "surface.raised", boxShadow: "modal" } },
    },
  },
  globalCss: {
    // Native controls and scrollbars follow the same theme as the tokens.
    ":root": {
      colorScheme: "light dark",
      WebkitTextSizeAdjust: "100%",
      // Panda's preflight reads these for code, selections and default borders.
      "--global-font-body": "{fonts.sans}",
      "--global-font-mono": "{fonts.mono}",
      "--global-color-border": "{colors.border.default}",
      "--global-color-selection": "{colors.selection.background}",
    },
    // On the page or a section, so its native controls and scrollbars follow.
    "[data-theme=light]": { colorScheme: "light" },
    "[data-theme=dark]": { colorScheme: "dark" },
    body: {
      layerStyle: "page",
      fontFamily: "sans",
      textStyle: "interface.md",
      WebkitFontSmoothing: "antialiased",
    },
    "a:where(:any-link)": {
      color: "link.text",
      textDecorationLine: "underline",
      textDecorationColor: "link.underline",
      textUnderlineOffset: "3px",
      _hover: { textDecorationColor: "currentColor" },
    },
    ":focus-visible": {
      outlineWidth: "focus",
      outlineStyle: "solid",
      outlineColor: "focus.ring",
      outlineOffset: "2px",
    },
    "@media (prefers-reduced-motion: reduce)": {
      "*, *::before, *::after": {
        animationDuration: "0.01ms !important",
        transitionDuration: "0.01ms !important",
      },
    },
  },
});
