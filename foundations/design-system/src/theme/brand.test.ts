import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, test } from "vite-plus/test";

import { hex, resolve } from "./contrast.ts";

// Friction's icon is a file of its own, for places tokens can't reach, such
// as a browser tab, so its colors are written out rather than referenced.
const directory = join(import.meta.dirname, "../../brand");

describe.each(["icon", "favicon"])("%s.svg", (name) => {
  const svg = readFileSync(join(directory, `${name}.svg`), "utf8");

  test("draws its sparks in the spark color", () => {
    const stops = [
      ...svg.matchAll(/<linearGradient id="[^"]*spark[^>]*>(.*?)<\/linearGradient>/gu),
    ];
    expect(stops.length).toBeGreaterThan(0);
    for (const [, gradient] of stops) {
      expect(gradient).toContain(`stop-color="${hex(resolve("{colors.spark.dark}"))}"`);
    }
  });

  // Ids shared between the files would clash on a page that holds both.
  test("names its ids after the file", () => {
    const ids = [...svg.matchAll(/\sid="([^"]*)"/gu)].map(([, id]) => id);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.filter((id) => !String(id).startsWith(`${name}-`))).toEqual([]);
  });

  test("paints only with gradients it defines", () => {
    const ids = new Set([...svg.matchAll(/\sid="([^"]*)"/gu)].map(([, id]) => id));
    const references = [...svg.matchAll(/url\(#([^)]*)\)/gu)].map(([, id]) => id);
    expect(references.length).toBeGreaterThan(0);
    expect(references.filter((id) => !ids.has(id))).toEqual([]);
  });
});
