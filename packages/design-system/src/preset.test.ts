import { expect, test } from "vite-plus/test";
import { friction } from "./preset.ts";

// Every semantic token by its path, such as `shadows.popover`, with the
// conditions it defines a value for.
function semanticTokens(node: unknown, path: string): [string, string[]][] {
  if (typeof node !== "object" || node === null) return [];
  if ("value" in node) {
    const { value } = node;
    const conditions = typeof value === "object" && value !== null ? Object.keys(value) : [];
    return [[path, conditions.toSorted()]];
  }
  return Object.entries(node).flatMap(([key, child]) =>
    semanticTokens(child, path ? `${path}.${key}` : key),
  );
}

const tokens = semanticTokens(friction.theme?.semanticTokens, "");

test("defines semantic tokens", () => {
  expect(tokens.length).toBeGreaterThan(0);
});

test.each(tokens)("%s is defined in both themes", (_, conditions) => {
  expect(conditions).toEqual(["_dark", "base"]);
});
