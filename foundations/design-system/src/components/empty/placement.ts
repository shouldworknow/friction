import { expect } from "storybook/test";

import { resolvedColor, systemColor, whenForced } from "../testing.ts";

/**
 * Checks a page's drawing: its lines, not only its box, start where the
 * words beneath start and end at its bottom, so the space to the title is
 * the same in every situation. Its faces fill with the page, or the canvas
 * in forced colors.
 */
export async function expectDrawingInPlace(canvasElement: HTMLElement) {
  const drawing = canvasElement.querySelector(".empty__drawing")!;
  const lines = drawing.querySelector("g")!.getBoundingClientRect();
  const title = canvasElement.querySelector(".empty__title")!.getBoundingClientRect();
  await expect(Math.abs(lines.left - title.left)).toBeLessThan(1);
  await expect(Math.abs(lines.bottom - drawing.getBoundingClientRect().bottom)).toBeLessThan(1);
  await expect(getComputedStyle(drawing.querySelector("[data-fill]")!).fill).toBe(
    whenForced(systemColor("Canvas"), resolvedColor("surface.page", canvasElement)),
  );
}
