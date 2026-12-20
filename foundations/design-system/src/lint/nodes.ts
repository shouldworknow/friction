/** An ESTree node, read without trusting its shape. */
export type Node = { type: unknown; [key: string]: unknown };

export function isNode(value: unknown): value is Node {
  return typeof value === "object" && value !== null && "type" in value;
}

/** A node's ancestors, from the nearest. */
export function* ancestors(node: { parent?: unknown }): Generator<Node> {
  for (let ancestor = node.parent; isNode(ancestor); ancestor = ancestor["parent"]) yield ancestor;
}

/**
 * The name of a property's key, if it is written literally: an identifier, or
 * a string, computed or not.
 */
export function keyName(property: { key: unknown; computed?: unknown }): string | undefined {
  const { key, computed } = property;
  if (
    computed !== true &&
    isNode(key) &&
    key.type === "Identifier" &&
    typeof key["name"] === "string"
  )
    return key["name"];
  return text(key);
}

/** The value of a string literal. */
export function text(node: unknown): string | undefined {
  if (isNode(node) && node.type === "Literal" && typeof node["value"] === "string")
    return node["value"];
  return undefined;
}
