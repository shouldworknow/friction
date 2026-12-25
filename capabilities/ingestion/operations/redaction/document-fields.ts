import type { Node } from "jsonc-parser";
import { classify, type Detection } from "../../core/redaction/engine.ts";
import { childField, rootField, type FieldContext } from "../../core/redaction/fields.ts";
import { encodedSpans } from "./json-strings.ts";
import { itemField } from "./rules/command-options.ts";

export type Scan = {
  text: (value: string, field: FieldContext) => Promise<Detection[]>;
  number: (value: string, field: FieldContext) => Detection[];
};

export async function inspectFields(json: string, root: Node, scan: Scan, context: FieldContext) {
  const found: Detection[][] = [];
  const stack = [{ node: root, parent: context, hidden: false }];
  for (let entry = stack.pop(); entry; entry = stack.pop()) {
    const { node, parent } = entry;
    const hidden = entry.hidden || isMedia(node);
    const field = fieldFor(node, parent);
    if (node.type === "number")
      found.push(hidden ? [omission(json)] : numberDetections(json, node, scan, field));
    else if (typeof node.value === "string")
      found.push(
        hidden
          ? hiddenString(node)
          : encodedSpans(json, node.offset + 1, await scan.text(node.value, field)),
      );
    for (const [index, child] of (node.children ?? []).entries())
      stack.push({ node: child, parent: childContext(node, index, field), hidden });
  }
  return found.flat();
}

export function omission(json: string): Detection {
  return { kind: "uninspectable", start: 0, end: json.length };
}

function numberDetections(json: string, { offset, length }: Node, scan: Scan, field: FieldContext) {
  const end = offset + length;
  const spans = scan.number(json.slice(offset, end), field);
  // A confirmed credential omits the whole document, not just the number.
  const confirmed = spans.some((span) => !classify(span)?.possible);
  const masks = spans.map((span) => ({ ...span, start: offset, end, jsonNumber: true as const }));
  return confirmed ? [omission(json), ...masks] : masks;
}

function hiddenString({ offset, length }: Node): Detection[] {
  if (length <= 2) return [];
  return [{ kind: "uninspectable", start: offset + 1, end: offset + length - 1 }];
}

function childContext({ type, children }: Node, index: number, field: FieldContext) {
  if (type !== "array") return field;
  const item: unknown = children?.[index]?.value;
  const text = typeof item === "string" || typeof item === "number" ? String(item) : undefined;
  return itemField(field, children?.[index - 1]?.value, text);
}

function fieldFor(node: Node, parent: FieldContext) {
  if (node.parent?.type !== "property") return parent;
  if (node.parent.children?.[0] === node) return rootField;
  return childField(parent, memberLabel(node));
}

function isMedia(node: Node) {
  const label = memberLabel(node);
  if (label === "_meta" || /^(blob|binary|base64|image_url|input_audio)$/i.test(label)) return true;
  if (label !== "data") return false;
  const siblings = node.parent?.parent?.children ?? [];
  return siblings.some(
    ({ children }) =>
      children?.[0]?.value === "type" && /^(image|audio|video)$/i.test(String(children[1]?.value)),
  );
}

function memberLabel(node: Node) {
  const property = node.parent;
  if (property?.type !== "property" || property.children?.[1] !== node) return "";
  const name: unknown = property.children[0]?.value;
  if (name === "value") return aliasOf(property) ?? name;
  return typeof name === "string" ? name : "";
}

function aliasOf(property: Node) {
  const sibling = property.parent?.children?.find((child) =>
    /^(name|key)$/.test(String(child.children?.[0]?.value)),
  );
  const alias: unknown = sibling?.children?.[1]?.value;
  if (typeof alias === "string") return alias;
  return undefined;
}
