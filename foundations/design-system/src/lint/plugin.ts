import { type Visitor, definePlugin, defineRule } from "@oxlint/plugins";

import { palette } from "../tokens/contrast.ts";

// Primitive colors by name, such as gray.light.5. Keywords that look the same
// in every theme stay available.
const primitives = new Set(
  [...palette.keys()]
    .map((path) => path.replace(/^colors\./u, ""))
    .filter((name) => name !== "transparent" && name !== "currentColor"),
);
// Conditions that match any themed ancestor rather than the nearest one.
const themeConditions = new Set(["_dark", "_light", "_osDark", "_osLight"]);

/** Why a property in a style object bypasses the semantic tokens, if it does. */
export function check({ key, value }: { key: unknown; value: unknown }): string | undefined {
  const name = keyName(key);
  if (name !== undefined && themeConditions.has(name))
    return `Use a semantic token instead of ${name}: its value follows the nearest theme.`;
  const text = literal(value);
  if (text === undefined) return undefined;
  if (/^\[[\s\S]*\]$/u.test(text)) return `Use a token instead of the escape hatch ${text}.`;
  if (text.includes("var(--")) return `Use a token instead of the CSS variable in ${text}.`;
  const primitive = text.replace(/^\{colors\.(.*)\}$/u, "$1");
  if (primitives.has(primitive))
    return `Use a semantic role instead of the primitive color ${primitive}.`;
  return undefined;
}

/** Reports each property that bypasses the semantic tokens. */
export function visitor<Node extends { key: unknown; value: unknown }>(
  report: (node: Node, message: string) => void,
) {
  return {
    Property(node: Node) {
      const message = check(node);
      if (message !== undefined) report(node, message);
    },
  };
}

function keyName(node: unknown): string | undefined {
  if (typeof node !== "object" || node === null || !("type" in node)) return undefined;
  if (node.type === "Identifier" && "name" in node && typeof node.name === "string")
    return node.name;
  return literal(node);
}

function literal(node: unknown): string | undefined {
  if (typeof node !== "object" || node === null || !("type" in node)) return undefined;
  if (node.type !== "Literal" || !("value" in node)) return undefined;
  return typeof node.value === "string" ? node.value : undefined;
}

/**
 * Oxlint rules that keep components and features on the semantic tokens.
 * Token definitions in `src/tokens` are exempt.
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
