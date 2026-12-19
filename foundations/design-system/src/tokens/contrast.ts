import { colors } from "./colors.ts";

/** Every primitive color by its token path, such as `colors.gray.dark.12`. */
export const palette: ReadonlyMap<string, string> = flatten(colors, "colors", new Map());

function flatten(node: unknown, path: string, into: Map<string, string>): Map<string, string> {
  if (typeof node !== "object" || node === null) return into;
  if ("value" in node && typeof node.value === "string") return into.set(path, node.value);
  for (const [key, child] of Object.entries(node)) flatten(child, `${path}.${key}`, into);
  return into;
}

/** The OKLCH value of a token reference, such as `{colors.gray.dark.12}`. */
export function resolve(reference: string): string {
  const value = palette.get(reference.replace(/^\{(.*)\}$/u, "$1"));
  if (value === undefined) throw new Error(`No primitive color ${reference}`);
  return value;
}

/** The WCAG 2 contrast ratio between two `oklch(L C H)` colors. */
export function contrast(foreground: string, background: string): number {
  const [first, second] = [luminance(foreground), luminance(background)];
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

/** WCAG 2 relative luminance of an `oklch(L C H)` color within the sRGB gamut. */
export function luminance(color: string): number {
  const [red, green, blue] = linearSrgb(color);
  return 0.2126 * clamp(red) + 0.7152 * clamp(green) + 0.0722 * clamp(blue);
}

/** Whether an `oklch(L C H)` color is within the sRGB gamut, which luminance assumes. */
export function inGamut(color: string): boolean {
  return linearSrgb(color).every((channel) => channel >= -0.0001 && channel <= 1.0001);
}

function clamp(channel: number): number {
  return Math.min(Math.max(channel, 0), 1);
}

// OKLCH to linear sRGB, with Björn Ottosson's published OKLab matrices.
function linearSrgb(color: string): [number, number, number] {
  const match = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/u.exec(color);
  if (!match) throw new Error(`Expected oklch(L C H), found ${color}`);
  const [, lightness = "", chroma = "", hue = ""] = match;
  const radians = (Number(hue) * Math.PI) / 180;
  const a = Number(chroma) * Math.cos(radians);
  const b = Number(chroma) * Math.sin(radians);
  const l = (Number(lightness) + 0.396_337_777_4 * a + 0.215_803_757_3 * b) ** 3;
  const m = (Number(lightness) - 0.105_561_345_8 * a - 0.063_854_172_8 * b) ** 3;
  const s = (Number(lightness) - 0.089_484_177_5 * a - 1.291_485_548 * b) ** 3;
  return [
    4.076_741_662_1 * l - 3.307_711_591_3 * m + 0.230_969_929_2 * s,
    -1.268_438_004_6 * l + 2.609_757_401_1 * m - 0.341_319_396_5 * s,
    -0.004_196_086_3 * l - 0.703_418_614_7 * m + 1.707_614_701 * s,
  ];
}
