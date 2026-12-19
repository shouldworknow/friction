import { describe, expect, test } from "vite-plus/test";
import { contrast, inGamut, luminance, resolve } from "./contrast.ts";
import { colorRoles, type ColorRole } from "./roles.ts";
import { scales, type Theme } from "./scales.ts";

const themes: Theme[] = ["light", "dark"];
const { surface, border, text, link, outcome, accent, focus, selection } = colorRoles;
const surfaces = Object.entries<ColorRole>(surface);
const backgrounds = Object.entries<ColorRole>({ ...surface, selection: selection.background });
const textRoles = Object.entries<ColorRole>({ ...text, link: link.text, ...outcome });

function ratio(foreground: ColorRole, background: ColorRole, theme: Theme): number {
  return contrast(resolve(foreground[theme], theme), resolve(background[theme], theme));
}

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
});

describe.each(themes)("%s theme", (theme) => {
  test.each(Object.entries(scales))("every %s step is within the sRGB gamut", (_, scale) => {
    expect(scale[theme].filter((step) => !inGamut(step))).toEqual([]);
  });

  test.each(textRoles)("%s text meets WCAG AA on every background", (_, role) => {
    for (const [, background] of backgrounds)
      expect(ratio(role, background, theme)).toBeGreaterThanOrEqual(4.5);
  });

  test("text on ink meets WCAG AA, at rest and under the pointer", () => {
    expect(ratio(accent.onSolid, accent.solid, theme)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(accent.onSolid, accent.hover, theme)).toBeGreaterThanOrEqual(4.5);
  });

  test.each(surfaces)("control edges stand out from the %s surface", (_, background) => {
    expect(ratio(border.control, background, theme)).toBeGreaterThanOrEqual(3);
  });

  test.each(surfaces)("the focus ring stands out from the %s surface", (_, background) => {
    expect(ratio(focus.ring, background, theme)).toBeGreaterThanOrEqual(3);
  });
});
