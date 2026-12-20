import type { Decorator, Preview } from "@storybook/react-vite";

import { forcedColors } from "../src/components/testing.ts";
import "../src/fonts.ts";
import "../src/styles.css";

const overrides = ["light", "dark"] as const;

// Set the theme on the document, as an application would. "system" removes
// the override so the operating system setting applies.
const withTheme: Decorator = (Story, context) => {
  const theme = overrides.find((value) => value === context.globals["theme"]);
  const root = document.documentElement;
  if (theme) root.dataset["theme"] = theme;
  else delete root.dataset["theme"];
  return <Story />;
};

// In forced colors the person's contrast theme sets the colors. axe would
// still read Chromium's unforced text fill color and report contrast that
// isn't painted, so the light and dark runs check contrast instead.
const a11yConfig = forcedColors() ? { rules: [{ id: "color-contrast", enabled: false }] } : {};

const preview: Preview = {
  decorators: [withTheme],
  globalTypes: {
    theme: {
      description: "Color theme",
      toolbar: {
        title: "Theme",
        icon: "mirror",
        items: [
          { value: "system", title: "System" },
          { value: "light", title: "Light" },
          { value: "dark", title: "Dark" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: "system" },
  parameters: {
    layout: "fullscreen",
    a11y: { test: "error", config: a11yConfig },
  },
};

export default preview;
