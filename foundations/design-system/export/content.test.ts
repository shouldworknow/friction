import { expect, test } from "vite-plus/test";

import { missing } from "./content.ts";
import { tokens } from "./tokens.ts";

const known = {
  exports: ["Button"],
  tokens: tokens(),
};

test.each([
  ["a token", "Set it in `text-muted`.", "Set it in `text-faded`.", "text-faded"],
  ["a token of one word", "Mark it with `spark`.", "Mark it with `glow`.", "glow"],
  ["a text style", "Use `label-13`.", "Use `label-15`.", "label-15"],
  ["a variable", "var(--spacing-4)", "var(--spacing-7)", "spacing-7"],
  ["a component", "Use `Button`.", "Use `Knob`.", "Knob"],
])("finds %s that the code doesn't have", (_, kept, removed, name) => {
  expect(missing(kept, known)).toEqual([]);
  expect(missing(removed, known)).toEqual([name]);
});

test("leaves a page's own settings alone", () => {
  expect(missing("Read `prefers-color-scheme`.", known)).toEqual([]);
});
