import { expect, test } from "vite-plus/test";
import {
  checkAttribute,
  checkCall,
  checkSpread,
  checkStyleProperty,
  featureStyles,
  layoutProperties,
} from "./feature-styles.ts";

const identifier = (name: string) => ({ type: "Identifier", name });
// A property in an object that is an argument of a call to `callee`.
const argument = (callee: unknown) => ({
  type: "ObjectExpression",
  parent: { type: "CallExpression", callee, parent: null },
});
const css = argument(identifier("css"));
const property = (name: string, parent: unknown = css) => ({ key: identifier(name), parent });
const member = (object: unknown, name: string) => ({
  type: "MemberExpression",
  object,
  property: identifier(name),
});
const object = { type: "ObjectExpression" };

test("knows layout properties and their shorthands", () => {
  for (const name of ["display", "gap", "gridTemplateColumns", "px", "maxW", "inset", "order"])
    expect(layoutProperties).toContain(name);
  for (const name of ["zIndex", "isolation", "boxSizing", "scrollMarginTop", "scrollPaddingX"])
    expect(layoutProperties).toContain(name);
  for (const name of ["color", "background", "fontSize", "borderColor", "scrollbarColor"])
    expect(layoutProperties).not.toContain(name);
});

test.each(["display", "gridTemplateColumns", "paddingInline", "overflowX"])(
  "allows %s in css()",
  (name) => {
    expect(checkStyleProperty(property(name))).toBeUndefined();
  },
);

test.each(["_hover", "&:not(:last-child)", "@container (min-width: 40rem)", "base"])(
  "allows the condition %s, which nests layout",
  (name) => {
    expect(checkStyleProperty(property(name))).toBeUndefined();
  },
);

test.each(["color", "background", "textStyle", "borderRadius"])("rejects %s in css()", (name) => {
  expect(checkStyleProperty(property(name))).toMatch(`${name} isn't a layout property`);
});

test("checks properties nested in conditions and in css.raw()", () => {
  const nested = { type: "ObjectExpression", parent: { type: "Property", parent: css } };
  expect(checkStyleProperty(property("color", nested))).toMatch("color isn't");
  const raw = argument(member(identifier("css"), "raw"));
  expect(checkStyleProperty(property("color", raw))).toMatch("color isn't");
  const namespaced = argument(member(identifier("P"), "css"));
  expect(checkStyleProperty(property("color", namespaced))).toMatch("color isn't");
});

const computed = (key: unknown) => ({ key, computed: true, parent: css });

test("requires literal keys in css(), which it can check", () => {
  expect(checkStyleProperty(computed(identifier("color")))).toMatch("Write style keys literally");
  expect(checkStyleProperty(computed({ type: "Literal", value: "color" }))).toMatch("color isn't");
  expect(checkStyleProperty(computed({ type: "Literal", value: "gap" }))).toBeUndefined();
});

test("ignores objects outside css()", () => {
  expect(checkStyleProperty(property("color", argument(identifier("fetch"))))).toBeUndefined();
  expect(checkStyleProperty(property("color", null))).toBeUndefined();
  expect(checkStyleProperty({ key: { type: "PrivateIdentifier" }, parent: css })).toBeUndefined();
});

const call = (callee: unknown, ...args: unknown[]) => ({ callee, arguments: args });

test("rejects recipes in feature code", () => {
  expect(checkCall(call(identifier("cva"), object))).toMatch("instead of cva()");
  expect(checkCall(call(identifier("sva"), object))).toMatch("instead of sva()");
  expect(checkCall(call(member(identifier("P"), "cva"), object))).toMatch("instead of cva()");
  expect(checkCall(call(identifier("css"), object, object))).toBeUndefined();
  expect(checkCall(call({ type: "ArrowFunctionExpression" }))).toBeUndefined();
  expect(checkCall(call(null))).toBeUndefined();
});

test("requires styles written out in css(), which it can check", () => {
  const styles = identifier("styles");
  expect(checkCall(call(identifier("css"), object, styles))).toMatch("inline in css()");
  expect(checkCall(call(member(identifier("css"), "raw"), styles))).toMatch("inline in css()");
  expect(checkCall(call(identifier("fetch"), styles))).toBeUndefined();
});

test("rejects spreads in css()", () => {
  expect(checkSpread({ parent: css })).toMatch("instead of spreading");
  expect(checkSpread({ parent: argument(identifier("fetch")) })).toBeUndefined();
  // A spread argument is already reported as a call that isn't written out.
  expect(
    checkSpread({ parent: { type: "CallExpression", callee: identifier("css") } }),
  ).toBeUndefined();
  expect(checkSpread({ parent: null })).toBeUndefined();
});

test("rejects inline styles", () => {
  expect(checkAttribute({ name: { type: "JSXIdentifier", name: "style" } })).toMatch(
    "instead of style",
  );
  expect(checkAttribute({ name: { type: "JSXIdentifier", name: "className" } })).toBeUndefined();
  expect(checkAttribute({ name: null })).toBeUndefined();
});

test("reports only what goes beyond arranging components", () => {
  const reports: string[] = [];
  const rule = featureStyles((_, message) => reports.push(message));
  rule.Property({ ...property("gap") });
  rule.Property({ ...property("color") });
  rule.CallExpression(call(identifier("cva")));
  rule.SpreadElement({ parent: css });
  rule.JSXAttribute({ name: { type: "JSXIdentifier", name: "id" } });
  expect(reports).toEqual([
    expect.stringContaining("color isn't"),
    expect.stringContaining("instead of cva()"),
    expect.stringContaining("instead of spreading"),
  ]);
});
