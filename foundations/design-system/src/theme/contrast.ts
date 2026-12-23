import { primitiveColors, referencedColor } from "./primitive-colors.ts";

/** The OKLCH value of a token reference, such as `{colors.gray.dark.12}`. */
export function resolve(reference: string): string {
  const value = primitiveColors.get(referencedColor(reference) ?? "");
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

/**
 * How far apart two `oklch(L C H)` colors look, as the straight-line distance
 * between them in OKLab, where 0.02 is about the smallest difference people
 * notice side by side.
 */
export function distance(first: string, second: string): number {
  const [a, b] = [oklab(first), oklab(second)];
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** The `#rrggbb` hex of an `oklch(L C H)` color within the sRGB gamut. */
export function hex(color: string): string {
  const channels = linearSrgb(color).map((channel) => {
    const linear = clamp(channel);
    const encoded = linear <= 0.003_130_8 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055;
    return Math.round(encoded * 255)
      .toString(16)
      .padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

/** Whether an `oklch(L C H)` color is within the sRGB gamut, which luminance assumes. */
export function inGamut(color: string): boolean {
  return linearSrgb(color).every((channel) => channel >= -0.0001 && channel <= 1.0001);
}

function clamp(channel: number): number {
  return Math.min(Math.max(channel, 0), 1);
}

// OKLCH to OKLab: the same lightness, with chroma and hue as a and b.
function oklab(color: string): [number, number, number] {
  const match = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/u.exec(color);
  if (!match) throw new Error(`Expected oklch(L C H), found ${color}`);
  const [, lightness = "", chroma = "", hue = ""] = match;
  const radians = (Number(hue) * Math.PI) / 180;
  return [
    Number(lightness),
    Number(chroma) * Math.cos(radians),
    Number(chroma) * Math.sin(radians),
  ];
}

// OKLab to linear sRGB, with Björn Ottosson's published OKLab matrices.
function linearSrgb(color: string): [number, number, number] {
  const [lightness, a, b] = oklab(color);
  const l = (lightness + 0.396_337_777_4 * a + 0.215_803_757_3 * b) ** 3;
  const m = (lightness - 0.105_561_345_8 * a - 0.063_854_172_8 * b) ** 3;
  const s = (lightness - 0.089_484_177_5 * a - 1.291_485_548 * b) ** 3;
  return [
    4.076_741_662_1 * l - 3.307_711_591_3 * m + 0.230_969_929_2 * s,
    -1.268_438_004_6 * l + 2.609_757_401_1 * m - 0.341_319_396_5 * s,
    -0.004_196_086_3 * l - 0.703_418_614_7 * m + 1.707_614_701 * s,
  ];
}
