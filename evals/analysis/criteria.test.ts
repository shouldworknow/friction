import { expect, test } from "vite-plus/test";
import { referenceCounts } from "./criteria.ts";

test("Harbor counts detail calls separately from distinct issues", () => {
  expect(referenceCounts()).toEqual({
    reads: 142,
    exhaustiveRuns: 4,
    inProgressPoints: 8,
    manualRuns: 4,
  });
});
