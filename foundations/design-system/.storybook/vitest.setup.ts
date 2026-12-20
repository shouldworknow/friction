import { afterEach, beforeAll } from "vite-plus/test";
import { commands, page, server } from "vite-plus/test/browser";

import { forcedColors } from "../src/components/testing.ts";

declare module "vite-plus/test/browser" {
  interface BrowserCommands {
    restoreForcedColors: () => Promise<void>;
  }
}

beforeAll(async () => {
  if (forcedColors()) await commands.restoreForcedColors();
});

// Compare each story's final state, after its play function, with a reference
// screenshot. References come from Linux, as in CI, because font rendering
// differs between operating systems.
afterEach(async ({ expect, task }) => {
  if (server.platform !== "linux" || task.result?.state !== "pass") return;
  // Stories render into a container beside Storybook's own wrappers.
  const canvas = document.body.querySelector(":scope > div:not(.sb-wrapper)");
  if (canvas === null) throw new Error("The story's canvas is missing.");
  // A dialog renders outside the canvas, so capture the viewport it fills,
  // with the dimmed page behind it, or the drawer the shell opens. Their
  // recipes name them.
  const dialog = document.querySelector(".dialog__viewport, .shell__drawer");
  await document.fonts.ready;
  await expect(page.elementLocator(dialog ?? canvas)).toMatchScreenshot(task.name);
});
