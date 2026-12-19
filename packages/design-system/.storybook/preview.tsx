import type { Decorator, Preview } from "@storybook/react-vite";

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
    a11y: { test: "error" },
  },
};

export default preview;
