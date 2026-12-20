import { type Visitor, definePlugin, defineRule } from "@oxlint/plugins";

import { palette, referencedColor } from "../theme/palette.ts";

// Primitive colors by name, such as gray.light.5. Keywords that look the same
// in every theme stay available.
const primitives = new Set(
  [...palette.keys()].filter((name) => name !== "transparent" && name !== "currentColor"),
);
// Conditions that match any themed ancestor rather than the nearest one.
const themeConditions = new Set(["_dark", "_light", "_osDark", "_osLight"]);

interface Property {
  key: unknown;
  value: unknown;
  parent?: unknown;
}

/**
 * Why a property bypasses the semantic tokens, if it does. Properties within
 * a token's value, where primitives and themes belong, are exempt.
 */
export function check(property: Property): string | undefined {
  if (inTokenValue(property)) return undefined;
  return checkKey(keyName(property.key)) ?? checkValue(text(property.value));
}

/** Reports each property that bypasses the semantic tokens. */
export function visitor<Node extends Property>(report: (node: Node, message: string) => void) {
  return {
    Property(node: Node) {
      const message = check(node);
      if (message !== undefined) report(node, message);
    },
  };
}

function checkKey(name: string | undefined): string | undefined {
  if (name === undefined || !themeConditions.has(name)) return undefined;
  return `Use a semantic token instead of ${name}: its value follows the nearest theme.`;
}

function checkValue(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  if (/^\[[\s\S]*\]$/u.test(value)) return `Use a token instead of the escape hatch ${value}.`;
  if (value.includes("var(--")) return `Use a token instead of the CSS variable in ${value}.`;
  const color = referencedColor(value) ?? value;
  if (primitives.has(color)) return `Use a semantic role instead of the primitive color ${color}.`;
  return undefined;
}

function inTokenValue(property: Property): boolean {
  for (let node = property.parent; isNode(node); node = node["parent"]) {
    if (node.type === "Property" && keyName(node["key"]) === "value") return true;
  }
  return false;
}

function keyName(node: unknown): string | undefined {
  if (isNode(node) && node.type === "Identifier" && typeof node["name"] === "string")
    return node["name"];
  return text(node);
}

function text(node: unknown): string | undefined {
  if (isNode(node) && node.type === "Literal" && typeof node["value"] === "string")
    return node["value"];
  return undefined;
}

function isNode(value: unknown): value is { type: unknown; [key: string]: unknown } {
  return typeof value === "object" && value !== null && "type" in value;
}

/**
 * Oxlint rules that keep components and features on the semantic tokens.
 *
 * `semantic-tokens` checks every object property, not only those in style
 * calls, because shared styles are plain objects too. Data that only looks
 * like a style can disable it for that line, with the reason.
 */
export default definePlugin({
  meta: { name: "design-system" },
  rules: {
    "semantic-tokens": defineRule({
      create: (context) =>
        visitor<Parameters<NonNullable<Visitor["Property"]>>[0]>((node, message) =>
          context.report({ node, message }),
        ),
    }),
  },
});
