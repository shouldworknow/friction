import { primitiveColors, referencedColor } from "../theme/primitive-colors.ts";
import { ancestors, keyName, stringLiteral } from "./nodes.ts";

// Primitive colors by name, such as gray.light.5. Keywords that look the same
// in every theme stay available, and so does the canvas within forced colors,
// where the system decides every color.
const keywords = new Set(["transparent", "currentColor"]);
const forcedOnly = new Set(["canvas"]);
const primitives = new Set([...primitiveColors.keys()].filter((name) => !keywords.has(name)));
// What Base UI measures and sets on an element, such as the width of what
// opened a popup, the height of a panel's detail or a toast's place in its
// stack. No token can stand in for them, since a token is resolved where it's
// defined, on the root.
const measured = new Set([
  "anchor-width",
  "anchor-height",
  "available-width",
  "available-height",
  "transform-origin",
  "collapsible-panel-height",
  "toast-index",
  "toast-offset-y",
  "toast-height",
  "toast-frontmost-height",
]);

// Whether every CSS variable a value reads is one Base UI measures.
function measuredOnly(value: string): boolean {
  return [...value.matchAll(/var\(\s*--([\w-]+)/gu)].every(([, name]) => measured.has(name ?? ""));
}
// Conditions that match any themed ancestor rather than the nearest one.
const themeConditions = new Set(["_dark", "_light", "_osDark", "_osLight"]);

interface Property {
  key: unknown;
  computed?: unknown;
  value: unknown;
  parent?: unknown;
}

/** Properties within a token's value, where primitives and themes belong, are exempt. */
export function checkProperty(property: Property): string | undefined {
  if (within(property, "value")) return undefined;
  return (
    checkKey(keyName(property)) ??
    checkValue(stringLiteral(property.value), inForcedColors(property))
  );
}

/**
 * Reports each property that bypasses the semantic tokens. It checks every
 * object property, not only those in style calls, because shared styles are
 * plain objects too. Data that only looks like a style can disable it for
 * that line, with the reason.
 */
export function semanticTokens<Visited extends Property>(
  report: (node: Visited, message: string) => void,
) {
  return {
    Property(node: Visited) {
      const message = checkProperty(node);
      if (message !== undefined) report(node, message);
    },
  };
}

function checkKey(name: string | undefined): string | undefined {
  if (name === undefined || !themeConditions.has(name)) return undefined;
  return `Use a semantic token instead of ${name}: its value follows the nearest theme.`;
}

function checkValue(value: string | undefined, forced: boolean): string | undefined {
  if (value === undefined) return undefined;
  if (/^\[[\s\S]*\]$/u.test(value)) return `Use a token instead of the escape hatch ${value}.`;
  if (value.includes("var(--") && !measuredOnly(value))
    return `Use a token instead of the CSS variable in ${value}.`;
  const color = referencedColor(value) ?? value;
  if (forced && forcedOnly.has(color)) return undefined;
  if (forcedOnly.has(color))
    return `Use ${color} only within _highContrast: elsewhere it follows the color scheme.`;
  if (primitives.has(color)) return `Use a semantic role instead of the primitive color ${color}.`;
  return undefined;
}

// Within forced colors, or a condition's value for them, such as
// `fill: { base: "surface.page", _highContrast: "canvas" }`.
function inForcedColors(property: Property): boolean {
  return keyName(property) === "_highContrast" || within(property, "_highContrast");
}

/** Whether a property sits within another named `key`, such as a token's `value`. */
function within(property: Property, key: string): boolean {
  for (const node of ancestors(property)) {
    if (
      node.type === "Property" &&
      keyName({ key: node["key"], computed: node["computed"] }) === key
    )
      return true;
  }
  return false;
}
