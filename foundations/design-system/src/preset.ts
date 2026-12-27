import { type Config, definePreset } from "@pandacss/dev";
import base from "@pandacss/preset-base";

import { announcer } from "./components/announcer/recipe.ts";
import { badge } from "./components/badge/recipe.ts";
import { beforeAfter } from "./components/before-after/recipe.ts";
import { breadcrumbs } from "./components/breadcrumbs/recipe.ts";
import { button } from "./components/button/recipe.ts";
import { commandPalette } from "./components/command/recipe.ts";
import { dialog } from "./components/dialog/recipe.ts";
import { disclosure } from "./components/disclosure/recipe.ts";
import { entries } from "./components/entries/recipe.ts";
import { empty } from "./components/empty/recipe.ts";
import { figure } from "./components/figures/recipe.ts";
import { loading, skeleton } from "./components/loading/recipe.ts";
import { shell, sidebar, standalone } from "./components/shell/recipe.ts";
import { shortcut } from "./components/shortcut/recipe.ts";
import { choice, field, select } from "./components/field/recipe.ts";
import { formSection } from "./components/form/recipe.ts";
import { filterBar } from "./components/filter/recipe.ts";
import { jsonTree } from "./components/json/recipe.ts";
import { textLink } from "./components/link/recipe.ts";
import { menu } from "./components/menu/recipe.ts";
import { pageHeader } from "./components/page/recipe.ts";
import { picker } from "./components/picker/recipe.ts";
import { progress } from "./components/progress/recipe.ts";
import { properties } from "./components/properties/recipe.ts";
import { scrollArea } from "./components/scroll/recipe.ts";
import { popover } from "./components/popover/recipe.ts";
import { column, inline, reading, stack } from "./components/layout/recipe.ts";
import { table, tableCell } from "./components/table/recipe.ts";
import { tabs } from "./components/tabs/recipe.ts";
import { icon } from "./components/icon/recipe.ts";
import { toast } from "./components/toast/recipe.ts";
import { tooltip } from "./components/tooltip/recipe.ts";
import { navigation, sidebarButton } from "./components/navigation/recipe.ts";
import { notice } from "./components/notice/recipe.ts";
import { occurrences } from "./components/occurrences/recipe.ts";
import { status } from "./components/status/recipe.ts";
import { heading, text } from "./components/text/recipe.ts";
import { actor } from "./patterns/actor/recipe.ts";
import { citation } from "./patterns/citation/recipe.ts";
import { interpretation } from "./patterns/interpretation/recipe.ts";
import { record } from "./patterns/record/recipe.ts";
import { timeline } from "./patterns/timeline/recipe.ts";
import { colors } from "./theme/colors.ts";
import { documentStyles } from "./theme/document.ts";
import { focusGradients, focusShadows, focusSpacing } from "./theme/focus.ts";
import { materials, opacities, shadows } from "./theme/materials.ts";
import { iconLines, keyframes, scales } from "./theme/scales.ts";
import { semanticColors } from "./theme/semantic-colors.ts";
import { textStyles, typography } from "./theme/typography.ts";

/**
 * Settings a preset can't hold. Spread them into every Panda config that uses
 * the preset. Components render Panda's default class names, so such a config
 * must not set a prefix or hash either.
 */
export const settings = {
  // Also on [data-theme=light], so a light section works inside a dark page.
  cssVarRoot: ":where(:root, :host, [data-theme=light])",
  jsxStyleProps: "none",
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

/** Friction's design tokens, themes, materials and components, on Panda's base preset. */
export const friction = definePreset({
  name: "@friction/design-system",
  presets: [base],
  plugins: [{ name: "without-base-patterns", hooks: { "preset:resolved": withoutBasePatterns } }],
  conditions: {
    extend: {
      // These match any themed ancestor, not the nearest, so only semantic tokens use them: their
      // variables follow the nearest theme.
      light: {
        "[data-theme=light] &": "@slot",
        "@media (prefers-color-scheme: light)": { ":root:not([data-theme=dark]) &": "@slot" },
      },
      dark: {
        "[data-theme=dark] &": "@slot",
        "@media (prefers-color-scheme: dark)": { ":root:not([data-theme=light]) &": "@slot" },
      },
      hoverEnabled: "&:hover:not([data-disabled])",
      // The shell's own width, not the window's, so it also adapts inside a narrower frame.
      sidebarBeside: "@container shell (min-width: 48rem)",
      paneBeside: "@container shell (min-width: 75rem)",
      headerBeside: "@container form-section (min-width: 40rem)",
    },
  },
  theme: {
    // Palettes would re-expose the primitive colors to components.
    colorPalette: { enabled: false },
    tokens: {
      colors,
      ...typography,
      ...scales,
      spacing: { ...scales.spacing, ...focusSpacing },
      shadows: focusShadows,
      gradients: focusGradients,
    },
    semanticTokens: {
      colors: semanticColors,
      opacity: opacities,
      shadows,
      borderWidths: iconLines,
    },
    textStyles,
    keyframes,
    layerStyles: materials,
    recipes: {
      badge,
      button,
      column,
      heading,
      icon,
      inline,
      reading,
      stack,
      tableCell,
      text,
    },
    slotRecipes: {
      beforeAfter,
      actor,
      announcer,
      breadcrumbs,
      choice,
      citation,
      commandPalette,
      dialog,
      disclosure,
      empty,
      entries,
      field,
      figure,
      filterBar,
      formSection,
      interpretation,
      jsonTree,
      loading,
      menu,
      navigation,
      notice,
      occurrences,
      pageHeader,
      picker,
      popover,
      progress,
      properties,
      record,
      scrollArea,
      select,
      shell,
      shortcut,
      sidebar,
      sidebarButton,
      skeleton,
      standalone,
      status,
      table,
      tabs,
      textLink,
      timeline,
      toast,
      tooltip,
    },
  },
  globalCss: documentStyles,
});
