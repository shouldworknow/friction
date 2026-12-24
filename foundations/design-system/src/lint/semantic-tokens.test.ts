import { expect, test } from "vite-plus/test";
import { checkProperty, semanticTokens } from "./semantic-tokens.ts";

const identifier = (name: string) => ({ type: "Identifier", name });
const literal = (value: unknown) => ({ type: "Literal", value });
const property = (key: string, value: unknown) => checkProperty({ key: identifier(key), value });

test.each(["_dark", "_light", "_osDark", "_osLight"])("rejects the %s condition", (name) => {
  expect(checkProperty({ key: identifier(name), value: {} })).toMatch(`instead of ${name}`);
  expect(checkProperty({ key: literal(name), value: {} })).toMatch(`instead of ${name}`);
});

test.each([
  ["the escape hatch", "[#bada55]", "escape hatch [#bada55]"],
  ["a CSS variable", "var(--colors-gray-light-5)", "CSS variable"],
  ["a CSS variable within others", "calc(var(--anchor-width) + var(--gap))", "CSS variable"],
  ["a measurement Base UI doesn't set", "var(--toast-width)", "CSS variable"],
  ["a CSS variable with a fallback", "var(--gap, 4px)", "CSS variable"],
  ["a primitive color", "gray.light.5", "primitive color gray.light.5"],
  ["a primitive reference", "{colors.slate.dark.11}", "primitive color slate.dark.11"],
  ["white", "white", "primitive color white"],
  ["the canvas outside forced colors", "canvas", "only within _highContrast"],
])("rejects %s", (_, value, message) => {
  expect(property("color", literal(value))).toMatch(message);
});

test.each([
  ["a semantic role", literal("text.muted")],
  ["a semantic reference", literal("{colors.border.default}")],
  ["transparent", literal("transparent")],
  ["currentColor", literal("currentColor")],
  ["a number", literal(4)],
  ["a variable", identifier("gray")],
  ["a computed value", { type: "CallExpression" }],
  ["a missing value", null],
  ["a popup's measurement, which Base UI sets", literal("var(--anchor-width)")],
  ["a panel's measured height, which Base UI sets", literal("var(--collapsible-panel-height)")],
  [
    "measurements combined with tokens",
    literal("calc(var(--toast-index) * {spacing.2} - var(--toast-offset-y))"),
  ],
])("allows %s", (_, value) => {
  expect(property("color", value)).toBeUndefined();
});

test("allows selectors as keys", () => {
  expect(checkProperty({ key: literal("[data-theme=dark]"), value: {} })).toBeUndefined();
  expect(checkProperty({ key: { type: "PrivateIdentifier" }, value: {} })).toBeUndefined();
  expect(checkProperty({ key: null, value: {} })).toBeUndefined();
});

test("reads a computed key by its value, not its variable's name", () => {
  expect(checkProperty({ key: identifier("_dark"), computed: true, value: {} })).toBeUndefined();
  expect(checkProperty({ key: literal("_dark"), computed: true, value: {} })).toMatch(
    "instead of _dark",
  );
});

test("reports only the properties that bypass the semantic tokens", () => {
  const reports: string[] = [];
  const rule = semanticTokens((_, message) => reports.push(message));
  rule.Property({ key: identifier("color"), value: literal("text.muted") });
  rule.Property({ key: identifier("color"), value: literal("gray.light.5") });
  expect(reports).toEqual(["Use a semantic role instead of the primitive color gray.light.5."]);
});

// A property's parents, from the nearest: an object within a property named `key`.
const within = (key: string, parent: unknown = null) => ({
  type: "ObjectExpression",
  parent: { type: "Property", key: identifier(key), parent },
});

test("allows primitives and themes within a token's value", () => {
  const value = within("value", within("muted"));
  expect(checkProperty({ key: identifier("_dark"), value: {}, parent: value })).toBeUndefined();
  expect(
    checkProperty({
      key: identifier("base"),
      value: literal("{colors.gray.light.11}"),
      parent: value,
    }),
  ).toBeUndefined();
});

test("checks properties nested within styles", () => {
  const style = within("_hover", within("tab"));
  expect(checkProperty({ key: identifier("_dark"), value: {}, parent: style })).toMatch(
    "instead of _dark",
  );
  expect(
    checkProperty({ key: identifier("color"), value: literal("white"), parent: style }),
  ).toMatch("primitive color white");
});

test("allows the canvas within forced colors", () => {
  const forced = within("_highContrast", within("drawing"));
  expect(
    checkProperty({ key: identifier("fill"), value: literal("canvas"), parent: forced }),
  ).toBeUndefined();
});

test("allows the canvas as a condition's value for forced colors", () => {
  const fill = within("fill", within("drawing"));
  expect(
    checkProperty({ key: identifier("_highContrast"), value: literal("canvas"), parent: fill }),
  ).toBeUndefined();
  expect(
    checkProperty({ key: identifier("base"), value: literal("canvas"), parent: fill }),
  ).toContain("only within _highContrast");
});
