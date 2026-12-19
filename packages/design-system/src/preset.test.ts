import { expect, test } from "vite-plus/test";
import { friction } from "./preset.ts";
import { colorRoles } from "./tokens/roles.ts";

const roles = Object.entries(colorRoles).flatMap(([group, members]) =>
  Object.keys(members).map((role) => `${group}.${role}`),
);

// Follows a dotted path, or a token reference such as {colors.gray.light.12}.
function lookup(node: unknown, path: unknown): unknown {
  return String(path)
    .replaceAll(/[{}]/gu, "")
    .split(".")
    .reduce<unknown>(
      (parent, key) =>
        parent instanceof Object
          ? Object.entries(parent).find(([name]) => name === key)?.[1]
          : undefined,
      node,
    );
}

test.each(roles)("%s has a value in both themes, from the scales", (role) => {
  const value = lookup(friction, `theme.semanticTokens.colors.${role}.value`);
  const light = lookup(value, "base");
  const dark = lookup(value, "_dark");

  expect(light).toMatch(/^\{colors\.(\w+\.light\.\d+|white)\}$/u);
  expect(dark).toMatch(/^\{colors\.(\w+\.dark\.\d+|white)\}$/u);
  expect(lookup(friction, `theme.tokens.${String(light)}.value`)).toMatch(/^oklch\(/u);
  expect(lookup(friction, `theme.tokens.${String(dark)}.value`)).toMatch(/^oklch\(/u);
});
