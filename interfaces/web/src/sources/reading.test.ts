import { expect, test } from "vite-plus/test";
import { moments } from "../../testing.ts";
import { isFailed } from "./words.ts";
import { neighbours, openedMoment, readingFrom } from "./reading.ts";

test.for([
  [{}, {}],
  [
    { record: "5", failed: "true" },
    { record: 5, failed: true },
  ],
  [
    { record: 5, failed: true },
    { record: 5, failed: true },
  ],
  [{ record: "-1", failed: "yes" }, {}],
  [{ record: "1.5" }, {}],
] as const)("the address %j reads as %j", ([address, reading]) => {
  expect(readingFrom(address)).toEqual(reading);
});

test("the chosen Record opens", () => {
  expect(openedMoment(moments, { record: 5 })?.position).toBe(5);
});

test.for([4, 11, 99])(
  "Record %i isn't a line to open, so the first failed call opens",
  (record) => {
    expect(openedMoment(moments, { record })?.position).toBe(3);
  },
);

test("a link to a call's Feedback opens the call", () => {
  expect(openedMoment(moments, { record: 6 })?.position).toBe(5);
});

test.for([
  [1, undefined, 3],
  [5, 3, 9],
  [9, 3, undefined],
] as const)("from Record %i, a filter leaves %s before it and %s after", ([open, ...expected]) => {
  const failed = moments.filter(isFailed);

  const { previous, next } = neighbours(failed, open);

  expect([previous?.position, next?.position]).toEqual(expected);
});

test("the first line opens when no call failed", () => {
  expect(openedMoment(moments.slice(0, 2), {})?.position).toBe(1);
});

test("nothing opens when there's nothing to open", () => {
  expect(openedMoment([], {})).toBeUndefined();
});
