import { describe, expect, test } from "vite-plus/test";
import { contrast, inGamut, luminance, palette, resolve } from "./contrast.ts";
import { semanticColors } from "./semantic-colors.ts";

interface Role {
  value: { base: string; _dark: string };
}

const { surface, border, text, link, outcome, accent, focus, selection } = semanticColors;
const surfaces = Object.entries<Role>(surface);
const backgrounds = Object.entries<Role>({ ...surface, selection: selection.background });
const textRoles = Object.entries<Role>({ ...text, link: link.text, ...outcome });
const roles = Object.entries(semanticColors).flatMap(([group, members]) =>
  Object.entries<Role>(members).map(([name, role]): [string, Role] => [`${group}.${name}`, role]),
);
// Panda names the dark value `_dark`, after its condition.
const light = ({ value: { base } }: Role) => base;
const dark = ({ value: { _dark: value } }: Role) => value;
const themes = [
  ["light", light],
  ["dark", dark],
] as const;

describe("conversion", () => {
  test("matches the luminance of white, black and an sRGB primary", () => {
    expect(luminance("oklch(1 0 0)")).toBeCloseTo(1, 4);
    expect(luminance("oklch(0 0 0)")).toBeCloseTo(0, 4);
    // sRGB red, #ff0000, has a WCAG luminance of 0.2126.
    expect(luminance("oklch(0.627955 0.257683 29.2339)")).toBeCloseTo(0.2126, 3);
  });

  test("gives the maximum contrast between white and black in either order", () => {
    expect(contrast("oklch(0 0 0)", "oklch(1 0 0)")).toBeCloseTo(21, 2);
    expect(contrast("oklch(1 0 0)", "oklch(0 0 0)")).toBeCloseTo(21, 2);
  });

  test("tells colors within the sRGB gamut from those outside it", () => {
    expect(inGamut("oklch(0.627955 0.257683 29.2339)")).toBe(true);
    expect(inGamut("oklch(0.7 0.3 145)")).toBe(false);
  });

  test("rejects colors in other notations", () => {
    expect(() => luminance("#ffffff")).toThrow("Expected oklch(L C H), found #ffffff");
  });

  test("rejects references to colors that don't exist", () => {
    expect(() => resolve("{colors.gray.dark.13}")).toThrow(
      "No primitive color {colors.gray.dark.13}",
    );
  });
});

test("every primitive color is within the sRGB gamut", () => {
  const values = [...palette.values()].filter((value) => value.startsWith("oklch"));
  expect(values.filter((value) => !inGamut(value))).toEqual([]);
});

describe.each(themes)("%s theme", (_theme, value) => {
  const ratio = (foreground: Role, background: Role) =>
    contrast(resolve(value(foreground)), resolve(value(background)));

  test.each(roles)("%s is a primitive color", (_, role) => {
    expect(resolve(value(role))).toMatch(/^oklch\(/u);
  });

  test.each(textRoles)("%s text meets WCAG AA on every background", (_, role) => {
    for (const [, background] of backgrounds)
      expect(ratio(role, background)).toBeGreaterThanOrEqual(4.5);
  });

  test("text on ink meets WCAG AA, at rest and under the pointer", () => {
    expect(ratio(accent.onSolid, accent.solid)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(accent.onSolid, accent.hover)).toBeGreaterThanOrEqual(4.5);
  });

  test.each(surfaces)("control edges stand out from the %s surface", (_, background) => {
    expect(ratio(border.control, background)).toBeGreaterThanOrEqual(3);
  });

  test.each(surfaces)("the focus ring stands out from the %s surface", (_, background) => {
    expect(ratio(focus.ring, background)).toBeGreaterThanOrEqual(3);
  });
});
