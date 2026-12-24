import { defineGlobalStyles } from "@pandacss/dev";

import type { StrictGlobalStyles } from "./strict.ts";

import { focusLink } from "./focus.ts";

const defaults = {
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
  // Only regular and medium are loaded, so bold would be synthesized.
  "b, strong": { fontWeight: "medium" },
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
    outlineOffset: "focus.offset",
  },
} satisfies StrictGlobalStyles;

/** Defaults for the whole document: its theme, text, links, focus and motion. */
export const documentStyles = defineGlobalStyles({
  ...defaults,
  // Overrides every element's motion, which no token expresses: Panda doesn't
  // resolve a token marked important here. Transitions still end and fire
  // events, and an endless animation, such as a spin, plays once and stops.
  // A disclosure's contents move on a part of their own.
  "@media (prefers-reduced-motion: reduce)": {
    "*, *::before, *::after, *::details-content": {
      animationDuration: "0.01ms !important",
      animationIterationCount: "1 !important",
      transitionDuration: "0.01ms !important",
    },
  },
});
