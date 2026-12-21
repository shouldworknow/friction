import { expect, test } from "vite-plus/test";
import { verifyToolchain } from "./toolchain.ts";

const pins = { node: "26.0.0", packageManager: "pnpm@12.0.0" };

test("accepts the pinned Node.js and pnpm versions", () => {
  expect(() => verifyToolchain(pins, { node: "26.0.0", pnpm: "12.0.0" })).not.toThrow();
});

test("reports the required and active Node.js versions", () => {
  expect(() => verifyToolchain(pins, { node: "24.0.0", pnpm: "12.0.0" })).toThrow(
    "Expected Node.js 26.0.0, found 24.0.0",
  );
});

test("reports the required and active package managers", () => {
  expect(() => verifyToolchain(pins, { node: "26.0.0", pnpm: "11.0.0" })).toThrow(
    "Expected pnpm@12.0.0, found pnpm@11.0.0",
  );
});

test("the active tools satisfy the workspace pins", async () => {
  await expect(import("./verify-setup.ts")).resolves.toBeDefined();
});
