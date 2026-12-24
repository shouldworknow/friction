import { afterEach, beforeAll, inject } from "vite-plus/test";
import { commands, page } from "vite-plus/test/browser";

import { forcedColors } from "./theme.ts";

declare module "vite-plus/test/browser" {
  interface BrowserCommands {
    restoreForcedColors: () => Promise<void>;
  }
}

// Storybook's Vitest plugin puts each story on its test's context.
declare module "vite-plus/test" {
  interface TestContext {
    story?: { tags: string[] };
  }
}

beforeAll(async () => {
  if (forcedColors()) await commands.restoreForcedColors();
});

// Whether a story's final state has a reference screenshot: those that only
// test behaviour, kept off the sidebar with "!dev", have none, unless tagged
// "screenshot" for their layout.
function screenshotted(story: { tags: string[] } | undefined): boolean {
  if (story === undefined) throw new Error("The test isn't a story's.");
  return story.tags.includes("dev") || story.tags.includes("screenshot");
}

declare module "vite-plus/test" {
  interface ProvidedContext {
    /** Whether the stories run in the browser the reference screenshots come from. */
    compareScreenshots: boolean;
  }
}

// Compare each story's final state, after its play function, with a reference
// screenshot, in the browser the references come from, since text renders
// differently elsewhere.
afterEach(async ({ expect, task, story }) => {
  if (!inject("compareScreenshots") || task.result?.state !== "pass") return;
  if (!screenshotted(story)) return;
  // Stories render into a container beside Storybook's own wrappers.
  const canvas = document.body.querySelector(":scope > div:not(.sb-wrapper, [data-announcer])");
  if (canvas === null) throw new Error("The story's canvas is missing.");
  await document.fonts.ready;
  if (!popupOpen(canvas)) {
    // Stories render in a frame the window's size, and the browser paints
    // nothing beyond it, so a taller story needs a taller frame. Its height
    // rounds up, since capturing even part of a pixel beyond the frame drops
    // forced colors, from then on.
    const { innerWidth: width, innerHeight: height } = window;
    const storyHeight = Math.ceil(canvas.getBoundingClientRect().height);
    const tall = storyHeight > height;
    if (tall) await page.viewport(width, storyHeight);
    try {
      await expect(page.elementLocator(canvas)).toMatchScreenshot(task.name);
      await expectForcedColorsKept();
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
    await expectForcedColorsKept();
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

// Capturing beyond the frame, even part of a pixel, makes Chromium capture
// without forced colors from then on, while computed styles still show them,
// so a screenshot would record the dark theme in their place. A magenta probe
// captured afterwards comes out in a system color only while they still apply.
async function expectForcedColorsKept(): Promise<void> {
  if (!forcedColors()) return;
  const probe = document.createElement("div");
  probe.style.cssText =
    "position: fixed; top: 0; left: 0; z-index: 2147483647; width: 8px; height: 8px; background-color: rgb(255, 0, 255)";
  document.body.append(probe);
  let base64: string;
  try {
    base64 = await page.screenshot({ element: probe, save: false });
  } finally {
    probe.remove();
  }
  const image = new Image();
  image.src = `data:image/png;base64,${base64}`;
  await image.decode();
  const pixel = document.createElement("canvas");
  pixel.width = 1;
  pixel.height = 1;
  const context = pixel.getContext("2d");
  if (context === null) throw new Error("No canvas to read the probe with.");
  context.drawImage(image, 4, 4, 1, 1, 0, 0, 1, 1);
  const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
  if (red === 255 && green === 0 && blue === 255) {
    throw new Error(
      "The screenshot was captured without forced colors, so it shows the dark theme.",
    );
  }
}
