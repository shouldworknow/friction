import type { StorybookConfig } from "@storybook/react-vite";

const config: StorybookConfig = {
  framework: "@storybook/react-vite",
  stories: ["../src/**/*.mdx", "../src/**/*.stories.tsx"],
  addons: ["@storybook/addon-a11y", "@storybook/addon-docs"],
  // Friction's icon, as the favicon.
  staticDirs: [{ from: "../brand", to: "/" }],
  storySorts: [{ order: ["Introduction", "Foundations", "Components", "Patterns"] }],
  core: {
    disableTelemetry: true,
    // The workspace's Vite config holds checks and tests, not build settings.
    builder: { name: "@storybook/builder-vite", options: { viteConfigPath: null } },
  },
};

export default config;
