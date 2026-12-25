import { afterEach, beforeAll, inject } from "vite-plus/test";
import { commands, page } from "vite-plus/test/browser";

import { forcedColors } from "./theme.ts";

declare module "vite-plus/test/browser" {
  interface BrowserCommands {
    restoreForcedColors: () => Promise<void>;
  }
}

declare module "vite-plus/test" {
  interface TestContext {
    story?: { tags: string[] };
  }
}

beforeAll(async () => {
  if (!forcedColors()) return;
  await commands.restoreForcedColors();
  // Playwright hides the caret with a color, which forced colors override, so it would blink.
  document.documentElement.style.setProperty("caret-animation", "manual");
});

// Stories tagged "!dev" only test behavior, unless "screenshot" says their layout matters too.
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

afterEach(async ({ expect, task, story }) => {
  if (!inject("compareScreenshots") || task.result?.state !== "pass") return;
  if (!screenshotted(story)) return;
  const canvas = document.body.querySelector(":scope > div:not(.sb-wrapper, [data-announcer])");
  if (canvas === null) throw new Error("The story's canvas is missing.");
  await document.fonts.ready;
  await repaint();
  if (!popupOpen(canvas)) {
    // The browser paints nothing beyond the frame, so a taller story needs a taller one. Rounded up,
    // since capturing even part of a pixel beyond it drops forced colors from then on.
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
  // Popups render outside the canvas.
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

// Chromium repaints only what changes, which draws some edges slightly differently depending on when
// each change landed. Moving the page to its own layer and back paints all of it afresh.
async function repaint(): Promise<void> {
  const { style } = document.documentElement;
  style.willChange = "transform";
  await painted();
  style.willChange = "";
  await painted();
}

async function painted(): Promise<void> {
  // A frame's callbacks run before it paints.
  await new Promise((resolve) => requestAnimationFrame(resolve));
  await new Promise((resolve) => requestAnimationFrame(resolve));
}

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

// Computed styles still show forced colors after a capture has dropped them, so this captures a
// magenta probe, which comes out in a system color only while they apply.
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
