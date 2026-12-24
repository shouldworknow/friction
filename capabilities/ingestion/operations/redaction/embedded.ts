import { parseTree, type Node, type ParseError } from "jsonc-parser";
import { documentEnd } from "../../core/json.ts";
import { childField, rootField, type FieldContext } from "../../core/redaction/fields.ts";
import { classify, type Detection } from "../../core/redaction/engine.ts";

// The parser reports offsets in the encoded document. Map only the boundaries
// we need, walking escape sequences once per decoded string.
function project(source: string, start: number, spans: Detection[]) {
  const offsets = new Set(spans.flatMap((span) => [span.start, span.end]));
  const positions = new Map<number, number>();
  let raw = start,
    decoded = 0;
  for (const end of [...offsets].toSorted((a, b) => a - b)) {
    while (decoded < end) {
      if (source[raw] === "\\") raw += source[raw + 1] === "u" ? 6 : 2;
      else raw++;
      decoded++;
    }
    positions.set(end, raw);
  }
  function encodedOffset(offset: number) {
    const position = positions.get(offset);
    if (position === undefined) throw new Error("Missing encoded redaction offset");
    return position;
  }
  return spans.map((span) => ({
    ...span,
    jsonDepth: (span.jsonDepth ?? 0) + 1,
    start: encodedOffset(span.start),
    end: encodedOffset(span.end),
  }));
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

export type Scan = (text: string, field: FieldContext, numeric?: boolean) => Promise<Detection[]>;

function fieldFor(node: Node, parent: FieldContext) {
  if (node.parent?.type !== "property") return parent;
  if (node.parent.children?.[0] === node) return rootField;
  return childField(parent, memberLabel(node));
}

// For excluded subtrees hide keys as well as values. String spans keep
// surrounding JSON valid. A numeric value requires omitting the document.
function excluded(node: Node) {
  const label = memberLabel(node);
  if (label === "_meta" || /^(blob|binary|base64|image_url|input_audio)$/i.test(label)) return true;
  if (label !== "data") return false;
  return node.parent?.parent?.children?.some(
    (field) =>
      field.children?.[0]?.value === "type" &&
      /^(image|audio|video)$/i.test(String(field.children[1]?.value)),
  );
}

function hideField(node: Node, found: Detection[], source: string) {
  if (node.type === "number") {
    found.push(...omission(source));
    return true;
  }
  if (node.type !== "string") return false;
  if (node.length > 2)
    found.push({
      kind: "uninspectable",
      start: node.offset + 1,
      end: node.offset + node.length - 1,
    });
  return true;
}

async function inspectDocument(source: string, root: Node, scan: Scan, context: FieldContext) {
  const found: Detection[] = [];
  const stack = [{ node: root, parent: context, hidden: false }];
  for (let entry = stack.pop(); entry; entry = stack.pop()) {
    const { node, parent, hidden } = entry;
    const omit = hidden || !!excluded(node);
    if (omit && hideField(node, found, source)) continue;
    const field = fieldFor(node, parent);
    // A confirmed credential still requires permanent omission.
    if (node.type === "number") {
      const start = node.offset,
        end = start + node.length;
      const spans = await scan(source.slice(start, end), field, true);
      if (spans.some((span) => !classify(span)?.possible)) found.push(...omission(source));
      found.push(...spans.map((span) => ({ ...span, start, end, jsonNumber: true as const })));
    }
    if (typeof node.value === "string") {
      const spans = await scan(node.value, field);
      found.push(...project(source, node.offset + 1, spans));
    }
    for (const child of node.children ?? [])
      stack.push({ node: child, parent: field, hidden: omit });
  }
  return found;
}

function omission(source: string): Detection[] {
  return [{ kind: "uninspectable", start: 0, end: source.length }];
}

function readDocument(input: string) {
  const errors: ParseError[] = [];
  let root: Node | undefined;
  try {
    root = parseTree(input, errors, { disallowComments: true });
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return async () => omission(input);
  }
  if (!root || errors.length) return undefined;
  return (scan: Scan, field = rootField) => inspectDocument(input, root, scan, field);
}

function* candidates(text: string) {
  const opening = /"(?=\s*(?:\\+"|[{[]))|\{\s*"|\[\s*(?:"|\[|\{|-?\d|true|false|null)/g;
  const quoted = /"(?:\\.|[^"\\])*"/y;
  for (let match = opening.exec(text); match; match = opening.exec(text)) {
    const start = match.index;
    let end: number;
    if (text[start] === '"') {
      quoted.lastIndex = start;
      if (!quoted.test(text)) continue;
      end = quoted.lastIndex;
    } else end = documentEnd(text, start);
    opening.lastIndex = end;
    const source = text.slice(start, end);
    // Keep an index embedded in a word (e.g. pass[1234]word) with its
    // surrounding prose during both detection and copy matching.
    if (/^\[\d+\]$/.test(source) && /[\w-]/.test(text[end] ?? "")) continue;
    const inspect = readDocument(source);
    yield { start, end, inspect };
  }
}

export type DocumentRange = { start: number; end: number };

// For positions in ascending order, skip documents that have already ended.
export function documentCursor(ranges: DocumentRange[]) {
  let index = 0;
  return (position: number) => {
    let current = ranges[index];
    while (current && current.end <= position) current = ranges[++index];
    return current;
  };
}

// Join MCP text blocks for valid documents that cross boundaries. If an
// incomplete document swallows later lines, give each line one independent
// parse. Remaining gaps are always examined as prose.
export function* documents(text: string) {
  for (const { start, end, inspect } of candidates(text)) {
    if (inspect) {
      yield { start, end, inspect };
      continue;
    }
    const source = text.slice(start, end);
    if (!source.includes("\n")) continue;
    yield* lineDocuments(source, start);
  }
}

function* lineDocuments(source: string, start: number) {
  let offset = start;
  for (const line of source.split("\n")) {
    for (const part of candidates(line)) {
      if (part.inspect)
        yield { start: offset + part.start, end: offset + part.end, inspect: part.inspect };
    }
    offset += line.length + 1;
  }
}
