import { expect, test } from "vite-plus/test";
import base from "@pandacss/preset-base";
import { friction, withoutBasePatterns } from "./preset.ts";
import { definitions, themes } from "./theme/definitions.ts";

const tokens = Object.entries(friction.theme?.semanticTokens ?? {}).flatMap(
  ([category, tree]: [string, object]) => definitions(tree, category),
);

test("defines semantic tokens", () => {
  expect(tokens.length).toBeGreaterThan(0);
});

test.each(tokens.map(({ path, values }) => [path, [...values.keys()].toSorted()] as const))(
  "%s is defined in both themes",
  (_, conditions) => {
    expect(conditions).toEqual(Object.values(themes).toSorted());
  },
);

test("leaves out the base preset's layout patterns", () => {
  expect(withoutBasePatterns({ name: base.name, preset: base })).toMatchObject({ patterns: {} });
  expect(base.patterns).toHaveProperty("stack");
});

test("leaves other presets as they are", () => {
  const other = { name: "other", patterns: base.patterns };
  expect(withoutBasePatterns({ name: other.name, preset: other })).toBe(other);
});
