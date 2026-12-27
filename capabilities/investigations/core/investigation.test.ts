import { expect, test } from "vite-plus/test";
import { progressOf } from "./investigation.ts";

test.for([
  { outcome: "finished", underWay: false, progress: "finished" },
  { outcome: null, underWay: true, progress: "underWay" },
  // Nothing else ends without an outcome: the server that ran its analyst stopped first.
  { outcome: null, underWay: false, progress: "interrupted" },
] as const)("$outcome, under way: $underWay, is $progress", ({ outcome, underWay, progress }) => {
  expect(progressOf(outcome, underWay)).toBe(progress);
});
