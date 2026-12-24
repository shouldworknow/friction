import { expect } from "storybook/test";

import { resolvedColor, systemColor, whenForced, present } from "../testing.ts";

/**
 * Checks a page's scene: it starts where the words beneath start and is as
 * wide as them, it paints its faces from the theme, or the canvas in forced
 * colors, and it leaves its shading and texture out in forced colors.
 */
export async function expectDrawingInPlace(canvasElement: HTMLElement) {
  const drawing = present(canvasElement.querySelector(".empty__drawing"));
  const scene = present(drawing.querySelector("svg")).getBoundingClientRect();
  const words = present(canvasElement.querySelector(".empty__words")).getBoundingClientRect();
  await expect(Math.abs(scene.left - words.left)).toBeLessThan(1);
  await expect(
    Math.abs(
      scene.right -
        present(canvasElement.querySelector(".empty__root")).getBoundingClientRect().right +
        paddingOf(canvasElement),
    ),
  ).toBeLessThan(1);
  await expect(getComputedStyle(present(drawing.querySelector('[data-fill="soil"]'))).fill).toBe(
    whenForced(systemColor("Canvas"), resolvedColor("illustration.soil", canvasElement)),
  );
  await expect(getComputedStyle(present(drawing.querySelector("[data-hidden]"))).display).toBe(
    whenForced("none", "inline"),
  );
}

// The space between the block's edge and what it says.
function paddingOf(canvasElement: HTMLElement): number {
  return Number.parseFloat(
    getComputedStyle(present(canvasElement.querySelector(".empty__root"))).paddingInlineEnd,
  );
}
