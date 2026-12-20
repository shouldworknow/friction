import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { defineConfig } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";

// Run every story as a test, with its accessibility checks, under the light
// and dark system setting. Reduced motion lets tests read settled styles.
const browserFor = (colorScheme: "light" | "dark") => ({
  browser: "chromium" as const,
  name: colorScheme,
  provider: playwright({ contextOptions: { colorScheme, reducedMotion: "reduce" } }),
});

export default defineConfig({
  plugins: [storybookTest({ configDir: `${import.meta.dirname}/.storybook` })],
  test: {
    name: "stories",
    browser: {
      enabled: true,
      headless: true,
      instances: [browserFor("light"), browserFor("dark")],
    },
  },
});
