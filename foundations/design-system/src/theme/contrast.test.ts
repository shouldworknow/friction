import { describe, expect, test } from "vite-plus/test";
import {
  contrast,
  distance,
  hex,
  inGamut,
  luminance,
  resolve,
  washedLuminance,
} from "./contrast.ts";
import { decorative, named, requirements, roles } from "./contrast-requirements.ts";
import { valueIn } from "./definitions.ts";
import { primitiveColors } from "./primitive-colors.ts";

type Role = (typeof roles)[number];

// A wash, such as hover, mixes a share of a color into whatever is beneath it.
const washPattern = /^color-mix\(in srgb, (\{[^}]+\}) (\d+)%, transparent\)$/u;
const washIn = (role: Role, theme: "light" | "dark") => {
  const match = washPattern.exec(valueIn(role, theme));
  return match && { color: resolve(match[1] ?? ""), share: Number(match[2]) / 100 };
};
const isWash = (role: Role) => washIn(role, "light") !== null;

// What a wash, such as hover, can sit on.
const underWash = named([
  "surface.page",
  "surface.panel",
  "surface.sunken",
  "surface.raised",
  "interpretation.surface",
  "error.surface",
  "warning.surface",
  "success.surface",
]);

const pairs = requirements.flatMap(({ foreground, background, minimum, besideWash = true }) => {
  const surfaces = named(background);
  const beneath = underWash.filter((surface) => surfaces.includes(surface));
  return named(foreground).flatMap((text) =>
    surfaces
      .filter((surface) => besideWash || !isWash(surface))
      .map((surface) => ({ text, surface, minimum, beneath })),
  );
});

// A role's color, or the color a wash mixes in.
const colorOf = (role: Role, theme: "light" | "dark") =>
  washIn(role, theme)?.color ?? resolve(valueIn(role, theme));

/** A background's luminance, or a wash's over each surface it can sit on. */
function luminances(role: Role, theme: "light" | "dark", beneath: readonly Role[]): number[] {
  const wash = washIn(role, theme);
  if (!wash) return [luminance(resolve(valueIn(role, theme)))];
  return beneath.map((surface) =>
    washedLuminance(resolve(valueIn(surface, theme)), wash.color, wash.share),
  );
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

  test("gives the hex of white, black and an sRGB primary", () => {
    expect(hex("oklch(1 0 0)")).toBe("#ffffff");
    expect(hex("oklch(0 0 0)")).toBe("#000000");
    expect(hex("oklch(0.627955 0.257683 29.2339)")).toBe("#ff0000");
  });

  test("measures no distance between a color and itself, and the same either way", () => {
    expect(distance("oklch(0.5 0.1 30)", "oklch(0.5 0.1 30)")).toBe(0);
    expect(distance("oklch(0 0 0)", "oklch(1 0 0)")).toBeCloseTo(1, 6);
    expect(distance("oklch(0.5 0.1 30)", "oklch(0.6 0.2 200)")).toBeCloseTo(
      distance("oklch(0.6 0.2 200)", "oklch(0.5 0.1 30)"),
      12,
    );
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
  const values = [...primitiveColors.values()].filter((value) => value.startsWith("oklch"));
  expect(values.filter((value) => !inGamut(value))).toEqual([]);
});

test("every role has a contrast requirement or is decorative", () => {
  const covered = new Set([
    ...pairs.flatMap(({ text, surface }) => [text.path, surface.path]),
    ...named(decorative).map(({ path }) => path),
  ]);
  expect(roles.map(({ path }) => path).filter((path) => !covered.has(path))).toEqual([]);
});

test("every name in a requirement matches a role", () => {
  const names = requirements.flatMap(({ foreground, background }) => [
    ...foreground,
    ...background,
  ]);
  expect(names.filter((name) => named([name]).length === 0)).toEqual([]);
});

describe.each(["light", "dark"] as const)("%s theme", (theme) => {
  test.each(roles.map((role) => [role.path, role] as const))(
    "%s is a primitive color, or a wash of one",
    (_, role) => {
      expect(colorOf(role, theme)).toMatch(/^oklch\(/u);
    },
  );

  test.each(pairs)(
    "$text.path on $surface.path reaches $minimum:1",
    ({ text, surface, minimum, beneath }) => {
      const foreground = resolve(valueIn(text, theme));
      const ratios = luminances(surface, theme, beneath).map((background) =>
        contrast(foreground, background),
      );
      expect(Math.min(...ratios)).toBeGreaterThanOrEqual(minimum);
    },
  );
});

/** How light a role is in dark. */
function darkLuminance(path: string): number {
  const role = roles.find((candidate) => candidate.path === path);
  if (role === undefined) throw new Error(`No role ${path}.`);
  return luminance(resolve(valueIn(role, "dark")));
}

// Shadows barely show in dark, so a button's fill alone raises it in a dialog.
test("in dark, a button's fill is lighter than a dialog's", () => {
  const fill = darkLuminance;
  expect(fill("surface.button")).toBeGreaterThan(fill("surface.raised"));
  expect(fill("surface.buttonHover")).toBeGreaterThan(fill("surface.button"));
});

// The roles the spark could be mistaken for: Friction's interpretation, which
// shares its family, and an error, which shares its warmth.
const lookalikes = ["interpretation.text", "error.text", "error.edge", "destructive"];

test.each(["light", "dark"] as const)(
  "in %s, the spark stands apart from what it could be mistaken for",
  (theme) => {
    const close = named(["spark"]).flatMap((spark) =>
      named(lookalikes).filter(
        (role) => distance(resolve(valueIn(spark, theme)), resolve(valueIn(role, theme))) < 0.12,
      ),
    );
    expect(close.map(({ path }) => path)).toEqual([]);
  },
);
