import { expect, test } from "vite-plus/test";
import { batches, fillPage } from "./page.ts";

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

const split = (sizes: number[]) => [...batches(sizes, (size) => size, 20)];

test("a batch can reach its limit but not exceed it", () => {
  expect(split([10, 10, 10, 11])).toEqual([[10, 10], [10], [11]]);
});

test("an item over the limit gets a batch of its own", () => {
  expect(split([5, 21, 5])).toEqual([[5], [21], [5]]);
});

test("a batch of small items ends at 256", () => {
  expect(split(Array.from({ length: 257 }, () => 0)).map(({ length }) => length)).toEqual([256, 1]);
});

test("nothing to split makes no batch", () => {
  expect(split([])).toEqual([]);
});
