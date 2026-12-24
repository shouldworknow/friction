import { expect, test } from "vite-plus/test";
import { fillPage } from "../core/page.ts";

const tenBytes = "12345678";

test("a page can use its whole limit", () => {
  expect(fillPage([tenBytes, tenBytes], 20)).toEqual([tenBytes, tenBytes]);
});

test("a page ends before the item that would pass its limit", () => {
  expect(fillPage([tenBytes, tenBytes, tenBytes], 29)).toEqual([tenBytes, tenBytes]);
});

test("an item over the limit gets a page of its own", () => {
  expect(fillPage([tenBytes, tenBytes], 5)).toEqual([tenBytes]);
});

test("the limit counts bytes rather than characters", () => {
  expect(fillPage(["🧭", "🧭"], 11)).toEqual(["🧭"]);
});
