import { expect, test } from "vite-plus/test";
import { explain, TooManyRecords } from "./problems.ts";

const tooMany = (sources: number, title: string | null) =>
  explain(
    new TooManyRecords({
      characters: 4_210_000,
      limit: 4_000_000,
      sources,
      largest: { title, characters: 3_900_000 },
    }),
  );

test("a source that is too large on its own isn't asked to be left out", () => {
  expect(tooMany(1, "Plan the cycle")).toBe(
    "This source holds 4.3 million characters of records, and one analysis can examine 4 million.",
  );
});

test.for([
  ["Plan the cycle", "The largest, “Plan the cycle”, holds 3,900,000 characters."],
  [null, "The largest holds 3,900,000 characters."],
] as const)("with several sources, the largest is named if it has a title: %s", ([title, says]) => {
  expect(tooMany(3, title)).toContain(`Choose fewer. ${says}`);
});
