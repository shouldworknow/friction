import { expect, test } from "vite-plus/test";
import { definitions, valueIn } from "./definitions.ts";

const tree = {
  white: { value: "oklch(1 0 0)" },
  text: {
    muted: {
      description: "Supporting text.",
      value: { base: "{colors.gray.light.11}", _dark: "{colors.gray.dark.11}" },
    },
  },
  ignored: "not a token",
};

test("lists every token by its path, with its values under each condition", () => {
  expect(definitions(tree, "colors")).toEqual([
    { path: "colors.white", description: "", values: new Map([["base", "oklch(1 0 0)"]]) },
    {
      path: "colors.text.muted",
      description: "Supporting text.",
      values: new Map([
        ["base", "{colors.gray.light.11}"],
        ["_dark", "{colors.gray.dark.11}"],
      ]),
    },
  ]);
});

// The token at a path, so tests can use it directly.
function token(path: string) {
  const found = definitions(tree).find((definition) => definition.path === path);
  if (!found) throw new Error(`No token ${path}`);
  return found;
}

test("leaves out values that aren't strings", () => {
  const odd = { odd: { value: { base: "a", _dark: 1 } }, empty: { value: null } };
  expect(definitions(odd).map(({ values }) => values)).toEqual([
    new Map([["base", "a"]]),
    new Map(),
  ]);
});

test("gives a semantic token's value in each theme", () => {
  expect(valueIn(token("text.muted"), "light")).toBe("{colors.gray.light.11}");
  expect(valueIn(token("text.muted"), "dark")).toBe("{colors.gray.dark.11}");
});

test("rejects a theme the token has no value for", () => {
  expect(() => valueIn(token("white"), "dark")).toThrow("white defines no dark value");
});
