import { expect, test } from "vite-plus/test";

import { middleDots } from "./middle-dot.ts";

// Written as an escape, so this file passes the rule it tests.
const dot = "\u00B7";

test("finds each middle dot, wherever it is", () => {
  const text = `const a = "Request ${dot} run 2";\n// run 2 ${dot} step 14\n<p>5 runs ${dot} 2 findings</p>`;
  expect(middleDots(text)).toEqual([19, 38, 58]);
});

test("allows text without one, and other dots", () => {
  expect(middleDots(`Finished in 18 steps. R2 S14, Ctrl \u2022 K \u2219`)).toEqual([]);
});
