import { join } from "node:path";

import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { defineConfig } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";
import type { ToMatchScreenshotOptions } from "vite-plus/test/node";

// Text renders differently on each machine, so screenshots are compared only in the browser that
// tools/reference-browser/reference-browser.ts starts. CI sets this to an empty string if that prints nothing.
const { FRICTION_REFERENCE_BROWSER: given } = process.env;
const referenceBrowser = given === "" ? undefined : given;

// Reduced motion lets tests read settled styles.
const browserFor = (
  name: string,
  contextOptions: { colorScheme: "light" | "dark"; forcedColors?: "active" },
) => ({
  browser: "chromium" as const,
  name,
  provider: playwright({
    ...(referenceBrowser !== undefined && {
      connectOptions: { wsEndpoint: referenceBrowser, exposeNetwork: "<loopback>" },
    }),
    contextOptions: {
      ...contextOptions,
      reducedMotion: "reduce",
      timezoneId: "Europe/London",
      locale: "en-GB",
    },
  }),
});

type Screenshot = Parameters<NonNullable<ToMatchScreenshotOptions["resolveScreenshotPath"]>>[0];

const screenshotPath = (directory: string) => (screenshot: Screenshot) =>
  join(
    screenshot.root,
    directory,
    screenshot.testFileDirectory,
    screenshot.testFileName,
    `${screenshot.arg}.${screenshot.project.name}${screenshot.ext}`,
  );

export default defineConfig({
  plugins: [storybookTest({ configDir: `${import.meta.dirname}/.storybook` })],
  // Dependencies found mid-run on a cold cache, such as CI's, would reload the page and fail its tests.
  optimizeDeps: { entries: ["src/**/*.stories.tsx"] },
  test: {
    name: "stories",
    globalSetup: ["./.storybook/requireReferenceBrowser.ts"],
    setupFiles: ["./.storybook/vitest.setup.ts"],
    provide: { compareScreenshots: referenceBrowser !== undefined },
    // Storybook stops tests from writing files, which screenshots need.
    api: { allowWrite: true },
    // Light, dark and forced colors run together. Files that run at the same time have separate pages.
    maxWorkers: 3,
    // Vitest requires projects in the same group to have the same number of workers.
    sequence: { groupOrder: 1 },
    browser: {
      enabled: true,
      headless: true,
      instances: [
        browserFor("light", { colorScheme: "light" }),
        browserFor("dark", { colorScheme: "dark" }),
        browserFor("forced", { colorScheme: "dark", forcedColors: "active" }),
      ],
      commands: {
        // Chromium sometimes starts a frame that matches forced colors without applying them.
        async restoreForcedColors({ page }) {
          await page.emulateMedia({ forcedColors: "none" });
          await page.emulateMedia({ forcedColors: "active" });
        },
      },
      expect: {
        toMatchScreenshot: {
          // The default treats a faint tint or a quiet line as unchanged.
          comparatorName: "pixelmatch",
          comparatorOptions: { threshold: 0.01 },
          resolveScreenshotPath: screenshotPath("screenshots"),
          resolveDiffPath: (screenshot) => screenshotPath(screenshot.attachmentsDir)(screenshot),
        },
      },
    },
  },
});
