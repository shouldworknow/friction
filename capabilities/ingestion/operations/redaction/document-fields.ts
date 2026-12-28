import type { Node } from "jsonc-parser";
import { unsavedMarker } from "../../core/content.ts";
import { classify, type Detection } from "../../core/redaction/engine.ts";
import {
  childField,
  memberLabels,
  rootField,
  type FieldContext,
} from "../../core/redaction/fields.ts";
import { curlItems, isCurl } from "../../core/redaction/rules/curl.ts";
import { encodedSpans } from "./json-strings.ts";
import { itemField } from "../../core/redaction/rules/command-options.ts";

export type Scan = {
  text: (value: string, field: FieldContext) => Promise<Detection[]>;
  number: (value: string, field: FieldContext) => Detection[];
};

export async function inspectFields(json: string, root: Node, scan: Scan, context: FieldContext) {
  const found: Detection[][] = [];
  const stack = [{ node: root, parent: context, hidden: false }];
  for (let entry = stack.pop(); entry; entry = stack.pop()) {
    const { node, parent } = entry;
    const hidden = entry.hidden || isUnsaved(node);
    const field = fieldFor(node, parent);
    if (node.type === "number")
      found.push(hidden ? [omission(json)] : numberDetections(json, node, scan, field));
    else if (typeof node.value === "string")
      found.push(
        hidden
          ? hiddenString(node)
          : encodedSpans(json, node.offset + 1, await scan.text(node.value, field)),
      );
    found.push(commandDetections(json, node));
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

function commandDetections(json: string, list: Node) {
  if (list.type !== "array") return [];
  const children = list.children ?? [];
  const areArguments = memberOf(list)?.siblings.some(([, value]) => isCurl(value));
  const items = curlItems(
    children.map((child): unknown => child.value),
    areArguments,
  );
  return children.flatMap(({ offset }, index) =>
    encodedSpans(json, offset + 1, items[index] ?? []),
  );
}

function childContext({ type, children }: Node, index: number, field: FieldContext) {
  if (type !== "array") return field;
  const item: unknown = children?.[index]?.value;
  const text = typeof item === "string" || typeof item === "number" ? String(item) : undefined;
  return itemField(field, children?.[index - 1]?.value, text);
}

function fieldFor(node: Node, parent: FieldContext) {
  const member = memberOf(node);
  if (member) return childField(parent, ...member.labels);
  const isName = node.parent?.type === "property";
  return isName ? rootField : parent;
}

function isUnsaved(node: Node) {
  const member = memberOf(node);
  return !!member && unsavedMarker(member.labels, member.siblings) !== undefined;
}

/** What describes a value that belongs to an object: its labels and the members beside it. */
function memberOf(node: Node) {
  const property = node.parent;
  if (property?.type !== "property" || property.children?.[1] !== node) return undefined;
  const siblings = (property.parent?.children ?? []).map(
    (sibling) => [memberName(sibling), sibling.children?.[1]?.value] as const,
  );
  return { labels: memberLabels(memberName(property), siblings), siblings };
}

const memberName = (property: Node) => String(property.children?.[0]?.value);
