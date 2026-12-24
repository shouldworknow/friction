import { expect } from "storybook/test";

import { part, present, resolvedColor, systemColor, whenForced } from "../testing.ts";

export async function expectDrawingInPlace(canvasElement: HTMLElement) {
  await expectAsWideAsTheWords(canvasElement);
  await expectPaintedFromTheTheme(canvasElement);
}

async function expectAsWideAsTheWords(canvasElement: HTMLElement) {
  const root = present(canvasElement.querySelector(part("empty", "root")));
  const words = present(canvasElement.querySelector(part("empty", "words")));
  const scene = present(canvasElement.querySelector(`${part("empty", "drawing")} svg`));
  const { left, right } = scene.getBoundingClientRect();
  const contentRight =
    root.getBoundingClientRect().right - Number.parseFloat(getComputedStyle(root).paddingInlineEnd);

  await expect(Math.abs(left - words.getBoundingClientRect().left)).toBeLessThan(1);
  await expect(Math.abs(right - contentRight)).toBeLessThan(1);
}

async function expectPaintedFromTheTheme(canvasElement: HTMLElement) {
  const soil = present(canvasElement.querySelector('[data-fill="soil"]'));
  const shading = present(canvasElement.querySelector("[data-hidden]"));

  await expect(getComputedStyle(soil).fill).toBe(
    whenForced(systemColor("Canvas"), resolvedColor("illustration.soil", canvasElement)),
  );
  await expect(getComputedStyle(shading).display).toBe(whenForced("none", "inline"));
}
