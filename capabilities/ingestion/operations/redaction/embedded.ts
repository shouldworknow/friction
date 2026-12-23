import { parseTree, type Node, type ParseError } from "jsonc-parser";
import { documentEnd } from "../../core/json.ts";
import { isCredential } from "../../core/redaction/fields.ts";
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
  return spans.map((span) => ({
    ...span,
    jsonDepth: (span.jsonDepth ?? 0) + 1,
    start: positions.get(span.start)!,
    end: positions.get(span.end)!,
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

// A field can have several applicable labels. credentials.Cookie.value
// needs both the enclosing mask and the cookie parser. A non-credential
// label belongs only to its own field, never to unrelated descendants.
export type FieldContext = readonly string[];
export const rootField: FieldContext = [];

export function childField(parent: FieldContext, label: string): FieldContext {
  const labels = parent.filter(isCredential);
  if (label && !labels.includes(label)) labels.push(label);
  return labels;
}

type Scan = (text: string, field: FieldContext, numeric?: boolean) => Promise<Detection[]>;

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
      /^(image|audio|video)$/i.test(String(field.children?.[1]?.value)),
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

async function inspectDocument(source: string, root: Node, scan: Scan) {
  const found: Detection[] = [];
  const stack = [{ node: root, parent: rootField, hidden: false }];
  while (stack.length) {
    const { node, parent, hidden } = stack.pop()!;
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

async function readDocument(input: string, scan: Scan) {
  const errors: ParseError[] = [];
  let root: Node | undefined;
  try {
    root = parseTree(input, errors, { disallowComments: true });
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return omission(input);
  }
  if (!root || errors.length) return undefined;
  return inspectDocument(input, root, scan);
}

async function* candidates(text: string, scan: Scan) {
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
    const spans = await readDocument(text.slice(start, end), scan);
    yield { start, end, spans };
  }
}

// Join MCP text blocks for valid documents that cross boundaries. If an
// incomplete document swallows later lines, give each line one independent
// parse. Remaining gaps are always examined as prose.
export async function* documents(text: string, scan: Scan) {
  for await (const { start, end, spans } of candidates(text, scan)) {
    if (spans) {
      yield { start, end, spans };
      continue;
    }
    const source = text.slice(start, end);
    if (!source.includes("\n")) continue;
    yield* lineDocuments(source, start, scan);
  }
}

async function* lineDocuments(source: string, offset: number, scan: Scan) {
  for (const line of source.split("\n")) {
    for await (const part of candidates(line, scan)) {
      if (part.spans)
        yield { start: offset + part.start, end: offset + part.end, spans: part.spans };
    }
    offset += line.length + 1;
  }
}
