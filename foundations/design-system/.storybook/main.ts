import type { StorybookConfig } from "@storybook/react-vite";

const config: StorybookConfig = {
  framework: "@storybook/react-vite",
  stories: ["../src/**/*.mdx", "../src/**/*.stories.tsx"],
  addons: ["@storybook/addon-a11y", "@storybook/addon-docs"],
  // Friction's icon, as the favicon.
  staticDirs: [{ from: "../brand", to: "/" }],
  // Foundations in the order people build with them, and components by what
  // they're for.
  storySorts: [
    {
      order: [
        "Introduction",
        "Foundations",
        ["Color", "Typography", "Space and sizes", "Materials", "Icons", "Motion"],
        "Components",
        ["Actions", "Forms", "Feedback", "Navigation", "Overlays", "Data", "Layout and text"],
        "Patterns",
      ],
    },
  ],
  core: {
    disableTelemetry: true,
    // The workspace's Vite config holds checks and tests, not build settings.
    builder: { name: "@storybook/builder-vite", options: { viteConfigPath: null } },
  },
};

export default config;
