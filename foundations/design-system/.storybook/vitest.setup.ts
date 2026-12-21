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
  const canvas = document.body.querySelector(":scope > div:not(.sb-wrapper, [data-announcer])");
  if (canvas === null) throw new Error("The story's canvas is missing.");
  await document.fonts.ready;
  if (!popupOpen(canvas)) {
    // Stories render in a frame the window's size, and the browser paints
    // nothing beyond it, so a taller story needs a taller frame.
    const { innerWidth: width, innerHeight: height } = window;
    const tall = canvas.scrollHeight > height;
    if (tall) await page.viewport(width, canvas.scrollHeight);
    try {
      await expect(page.elementLocator(canvas)).toMatchScreenshot(task.name);
    } finally {
      if (tall) await page.viewport(width, height);
    }
    return;
  }
  // A popup, such as a dialog or tooltip, renders outside the canvas, so
  // capture the whole window through an element that covers it.
  const whole = document.createElement("div");
  whole.style.cssText = "position: fixed; inset: 0; pointer-events: none";
  document.body.append(whole);
  try {
    await expect(page.elementLocator(whole)).toMatchScreenshot(task.name);
  } finally {
    whole.remove();
  }
});

// Whether a popup is open in a container beside the canvas. The Announcer's
// regions sit there too, unseen.
function popupOpen(canvas: Element): boolean {
  return [...document.body.children].some(
    (child) =>
      child !== canvas &&
      child instanceof HTMLDivElement &&
      !child.classList.contains("sb-wrapper") &&
      !child.hasAttribute("data-announcer") &&
      child.childElementCount > 0,
  );
}
