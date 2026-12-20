import { expect, test } from "vite-plus/test";
import { palette, referencedColor } from "./palette.ts";

test("names every primitive color without its category", () => {
  expect(palette.get("gray.light.12")).toMatch(/^oklch\(/u);
  expect(palette.get("white")).toBe("oklch(1 0 0)");
});

test("reads the color a token reference names", () => {
  expect(referencedColor("{colors.slate.dark.11}")).toBe("slate.dark.11");
  expect(referencedColor("slate.dark.11")).toBeUndefined();
  expect(referencedColor("{sizes.control}")).toBeUndefined();
});
