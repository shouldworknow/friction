import { definePreset } from "@pandacss/dev";

import { colorRoles, type ColorReference, type ColorRole } from "./tokens/roles.ts";
import { scales } from "./tokens/scales.ts";

type Tokens<T> = Record<string, { value: T; description?: string }>;

function scaleTokens(steps: readonly string[]): Tokens<string> {
  return Object.fromEntries(steps.map((value, index) => [String(index + 1), { value }]));
}

function reference(color: ColorReference, theme: "light" | "dark"): string {
  if (color === "white") return "{colors.white}";
  const [scale, step] = color.split(".");
  return `{colors.${scale}.${theme}.${step}}`;
}

function roleTokens(roles: Record<string, ColorRole>) {
  return Object.fromEntries(
    Object.entries(roles).map(([name, role]) => [
      name,
      {
        value: { base: reference(role.light, "light"), _dark: reference(role.dark, "dark") },
        description: role.description,
      },
    ]),
  );
}

const sans = "'IBM Plex Sans', ui-sans-serif, system-ui, sans-serif";
const mono = "'IBM Plex Mono', ui-monospace, monospace";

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

/** A named material: fill, border and radius, with a shadow where it floats. */
const material = {
  background: "surface.panel",
  color: "text.default",
  borderWidth: "thin",
  borderStyle: "solid",
  borderColor: "border.default",
  borderRadius: "md",
} as const;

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
      colors: {
        white: { value: "oklch(1 0 0)" },
        transparent: { value: "transparent" },
        currentColor: { value: "currentColor" },
        ...Object.fromEntries(
          Object.entries(scales).map(([name, scale]) => [
            name,
            { light: scaleTokens(scale.light), dark: scaleTokens(scale.dark) },
          ]),
        ),
      },
      fonts: {
        sans: { value: sans },
        mono: { value: mono },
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
        normal: { value: "0" },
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
      colors: Object.fromEntries(
        Object.entries(colorRoles).map(([group, roles]) => [group, roleTokens(roles)]),
      ),
      shadows: {
        popover: {
          value: {
            base: "0 4px 12px oklch(0.2 0.02 263 / 0.12), 0 1px 2px oklch(0.2 0.02 263 / 0.08)",
            _dark: "0 4px 12px oklch(0 0 0 / 0.5), 0 1px 2px oklch(0 0 0 / 0.4)",
          },
        },
        modal: {
          value: {
            base: "0 16px 48px oklch(0.2 0.02 263 / 0.18), 0 2px 6px oklch(0.2 0.02 263 / 0.1)",
            _dark: "0 16px 48px oklch(0 0 0 / 0.6), 0 2px 6px oklch(0 0 0 / 0.5)",
          },
        },
      },
    },
    textStyles: {
      interface: {
        xs: { value: textStyle("sans", "xs", "medium", "interface") },
        sm: { value: textStyle("sans", "sm", "regular", "interface") },
        md: { value: textStyle("sans", "md", "regular", "interface") },
      },
      reading: {
        md: { value: textStyle("sans", "lg", "regular", "reading") },
        lg: { value: { ...textStyle("sans", "xl", "medium", "tight"), letterSpacing: "tight" } },
        xl: { value: { ...textStyle("sans", "2xl", "medium", "tight"), letterSpacing: "tight" } },
      },
      record: {
        sm: { value: textStyle("mono", "xs", "regular", "interface") },
        md: { value: textStyle("mono", "sm", "regular", "interface") },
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
    ":root[data-theme=light]": { colorScheme: "light" },
    ":root[data-theme=dark]": { colorScheme: "dark" },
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

function textStyle(family: "sans" | "mono", size: string, weight: string, leading: string) {
  return { fontFamily: family, fontSize: size, fontWeight: weight, lineHeight: leading };
}
