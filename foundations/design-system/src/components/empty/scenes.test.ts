import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, test } from "vite-plus/test";

import { semanticColors } from "../../theme/semantic-colors.ts";

// What the recipe and the drawing rely on in a scene's file, so artwork that
// replaces it, such as an illustrator's, keeps working in every theme.
const directory = join(import.meta.dirname, "scenes");
const files = readdirSync(directory).filter((name) => name.endsWith(".svg"));
const roles = Object.keys(semanticColors.illustration);
const elements = (svg: string) => svg.match(/<[a-z][^>]*>/giu) ?? [];
// Elements painted by a role that neither say what they become in forced
// colors nor leave it out.
const unforced = (svg: string, paint: "fill" | "stroke") =>
  elements(svg)
    .filter((element) => element.includes(`data-${paint}=`))
    .filter((element) => !element.includes(`data-forced-${paint}=`))
    .filter((element) => !element.includes("data-hidden"));

test("each view's scene and the one for not found have a file", () => {
  expect(files.toSorted()).toEqual([
    "changes.svg",
    "experiences.svg",
    "findings.svg",
    "investigations.svg",
    "not-found.svg",
  ]);
});

describe.each(files)("%s", (name) => {
  const svg = readFileSync(join(directory, name), "utf8");

  test("marks its colors with the theme's illustration roles", () => {
    const marked = [...svg.matchAll(/data-(?:fill|stroke)="([^"]*)"/gu)].map(([, role]) => role);
    expect(marked.length).toBeGreaterThan(0);
    expect(marked.filter((role) => !roles.includes(String(role)))).toEqual([]);
    // A color of its own would ignore the theme.
    expect(svg).not.toMatch(/\s(?:fill|stroke|stop-color)="(?!none"|url\()[^"]*"/u);
    expect(svg).not.toMatch(/\sstyle=|<style/u);
  });

  test("says what each color becomes in forced colors, or leaves it out", () => {
    expect(unforced(svg, "fill")).toEqual([]);
    expect(unforced(svg, "stroke")).toEqual([]);
    // Only faces and ink: anything else, such as a typo, keeps its theme color.
    expect(svg.match(/data-forced-(?:fill|stroke)="(?!face"|ink")[^"]*"/gu)).toBeNull();
  });

  test("outlines its shapes in forced colors, where their fill turns to the canvas", () => {
    const unoutlined = elements(svg)
      .filter((element) => element.includes('data-forced-fill="face"'))
      .filter((element) => !element.includes('data-forced-stroke="ink"'))
      .filter((element) => !element.includes("data-hidden"))
      // The soil is the background, so it needs no outline.
      .filter((element) => !element.includes('data-fill="soil"'));
    expect(unoutlined).toEqual([]);
  });

  test("shades without gradients, which screenshots can't hold", () => {
    expect(svg).not.toMatch(/<(?:linear|radial)Gradient/u);
  });

  test("makes each of its ids unique where it's drawn", () => {
    const ids = [...svg.matchAll(/\bid="([^"]*)"/gu)].map(([, id]) => id);
    expect(ids.filter((id) => !String(id).includes("{id}"))).toEqual([]);
    // And refers only to its own, which the same replacement keeps in step.
    const references = [...svg.matchAll(/(?:url\(|href=")#([^)"]*)/gu)].map(
      ([, reference]) => reference,
    );
    expect(references.filter((reference) => !ids.includes(reference))).toEqual([]);
  });
});
