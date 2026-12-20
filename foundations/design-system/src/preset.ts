import { type Config, definePreset } from "@pandacss/dev";
import base from "@pandacss/preset-base";

import { button } from "./components/button/recipe.ts";
import { tabs } from "./components/tabs/recipe.ts";
import { focusLink } from "./focus.ts";
import { colors } from "./tokens/colors.ts";
import { semanticColors } from "./tokens/semantic-colors.ts";
import { shadows } from "./tokens/shadows.ts";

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
 * Settings a preset can't hold. Spread them into every Panda config that uses
 * the preset. Components render Panda's default class names, so such a config
 * must not set a prefix or hash either.
 */
export const settings = {
  // Define the light theme's variables on [data-theme=light] too, so a light
  // section inside a dark page works like a dark section inside a light page.
  cssVarRoot: ":where(:root, :host, [data-theme=light])",
  strictTokens: true,
  strictPropertyValues: true,
  validation: "error",
} as const satisfies Config;

/**
 * Leaves out the base preset's layout patterns, such as stack and linkOverlay:
 * Friction's own layout components take their place.
 */
export function withoutBasePatterns({ name, preset }: { name: string; preset: Config }): Config {
  return name === base.name ? { ...preset, patterns: {} } : preset;
}

/**
 * Friction's design tokens, themes and materials, on top of Panda's base
 * preset. Panda's default palette and layout patterns are left out, so only
 * Friction's tokens are available.
 */
export const friction = definePreset({
  name: "@friction/design-system",
  presets: [base],
  plugins: [{ name: "without-base-patterns", hooks: { "preset:resolved": withoutBasePatterns } }],
  conditions: {
    extend: {
      // Follow the system setting unless a data-theme attribute overrides it.
      // These match any themed ancestor, not the nearest, so only semantic
      // tokens use them: their variables follow the nearest theme.
      light: {
        "[data-theme=light] &": "@slot",
        "@media (prefers-color-scheme: light)": { ":root:not([data-theme=dark]) &": "@slot" },
      },
      dark: {
        "[data-theme=dark] &": "@slot",
        "@media (prefers-color-scheme: dark)": { ":root:not([data-theme=light]) &": "@slot" },
      },
      // Hover on a control that is available.
      hoverEnabled: "&:hover:not([data-disabled])",
    },
  },
  theme: {
    // Palettes would re-expose the primitive colors to components.
    colorPalette: { enabled: false },
    tokens: {
      colors,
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
      opacity: {
        // Fades a control that isn't available, in forced colors too.
        disabled: { value: "0.5" },
      },
      shadows: {
        // A bar on the leading edge of a focused region, such as a tab panel.
        focusEdge: { value: "inset 2px 0 {colors.focus.ring}" },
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
    semanticTokens: { colors: semanticColors, shadows },
    // Named by role and size in pixels, such as interface.14.
    textStyles: {
      interface: {
        12: {
          value: {
            fontFamily: "sans",
            fontSize: "12",
            fontWeight: "medium",
            lineHeight: "interface",
          },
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
    },
    recipes: { button },
    slotRecipes: { tabs },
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
      // Panda's preflight reads these for code, selections and default borders.
      "--global-font-body": "{fonts.sans}",
      "--global-font-mono": "{fonts.mono}",
      "--global-color-border": "{colors.border.default}",
      "--global-color-selection": "{colors.selection.background}",
    },
    // On the page or a section, so its native controls and scrollbars follow.
    "[data-theme=light]": { colorScheme: "light" },
    "[data-theme=dark]": { colorScheme: "dark" },
    body: { layerStyle: "page", textStyle: "interface.14" },
    "a:where(:any-link)": {
      color: "link.text",
      textDecorationLine: "underline",
      textDecorationColor: "link.underline",
      textUnderlineOffset: "3px",
      _hover: { textDecorationColor: "currentColor" },
      _focusVisible: focusLink,
    },
    // The ring for anything without its own focus style. See focus.ts.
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
