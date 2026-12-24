import { join } from "node:path";

import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { defineConfig } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";
import type { ToMatchScreenshotOptions } from "vite-plus/test/node";

// The browser the screenshots come from: Chromium in Playwright's image, which
// draws text the same on every machine. `vp run reference-browser` serves it,
// and CI always uses it. Elsewhere, browsers launch here and skip comparing.
const referenceBrowser = process.env["FRICTION_REFERENCE_BROWSER"];
if (process.env["CI"] !== undefined && referenceBrowser === undefined) {
  throw new Error("CI compares screenshots, so set FRICTION_REFERENCE_BROWSER.");
}

// Run every story as a test, with its accessibility checks, under the light
// and dark system settings and with forced colors, which emulate a contrast
// theme. Reduced motion lets tests read settled styles. A fixed time zone and
// locale keep moments the same in screenshots wherever the tests run.
const browserFor = (
  name: string,
  contextOptions: { colorScheme: "light" | "dark"; forcedColors?: "active" },
) => ({
  browser: "chromium" as const,
  name,
  provider: playwright({
    // The browser in the image reaches the tests' server through Playwright.
    ...(referenceBrowser !== undefined && {
      connectOptions: { wsEndpoint: referenceBrowser, exposeNetwork: "<loopback>" },
    }),
    // Grayscale text, since subpixel text turns grayscale wherever a layer
    // composites differently, such as while a menu opens, and screenshots
    // would differ by a few pixels from run to run.
    launchOptions: { args: ["--disable-lcd-text"] },
    contextOptions: {
      ...contextOptions,
      reducedMotion: "reduce",
      timezoneId: "Europe/London",
      locale: "en-GB",
    },
  }),
});

type Screenshot = Parameters<NonNullable<ToMatchScreenshotOptions["resolveScreenshotPath"]>>[0];

// Each instance keeps its own reference screenshots and diffs, named after it.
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
  // Find every story's dependencies before the first test. Found later, on a
  // cold cache such as CI's, they reload the page mid-run and fail its tests.
  optimizeDeps: { entries: ["src/**/*.stories.tsx"] },
  test: {
    name: "stories",
    setupFiles: ["./.storybook/vitest.setup.ts"],
    provide: { compareScreenshots: referenceBrowser !== undefined },
    // Storybook stops tests from writing files unless allowed, and screenshots
    // need to. Running commands stays off.
    api: { allowWrite: true },
    // Files would otherwise run side by side in one page, sharing its pointer
    // and focus, so one story's interactions could change another's.
    fileParallelism: false,
    browser: {
      enabled: true,
      headless: true,
      instances: [
        browserFor("light", { colorScheme: "light" }),
        browserFor("dark", { colorScheme: "dark" }),
        browserFor("forced", { colorScheme: "dark", forcedColors: "active" }),
      ],
      commands: {
        // Chromium sometimes starts a frame matching forced colors without
        // forcing its colors. Emulating them again applies them.
        async restoreForcedColors({ page }) {
          await page.emulateMedia({ forcedColors: "none" });
          await page.emulateMedia({ forcedColors: "active" });
        },
      },
      expect: {
        toMatchScreenshot: {
          // Strict enough to notice a faint tint or a quiet line, which the
          // default treats as unchanged. Rendering here is deterministic.
          comparatorName: "pixelmatch",
          comparatorOptions: { threshold: 0.01 },
          resolveScreenshotPath: screenshotPath("screenshots"),
          resolveDiffPath: (screenshot) => screenshotPath(screenshot.attachmentsDir)(screenshot),
        },
      },
    },
  },
});
