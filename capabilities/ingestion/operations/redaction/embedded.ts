import { parseTree, type Node, type ParseError } from "jsonc-parser";
import { documentEnd } from "../../core/json.ts";
import { rootField } from "../../core/redaction/fields.ts";
import { inspectFields, omission, type Scan } from "./document-fields.ts";
import { endOf } from "../../core/redaction/spans.ts";

export const nestingLimit = 12;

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

function* candidates(text: string) {
  const stringEnd = stringEnds(text);
  const opening = /"(?=\s*(?:\\+"|[{[]))|\{\s*"|\[\s*(?:"|\[|\{|-?\d|true|false|null)/g;
  for (let match = opening.exec(text); match; match = opening.exec(text)) {
    const start = match.index;
    const end = text[start] === '"' ? stringEnd(start) : documentEnd(text, start);
    if (end === undefined) continue;
    opening.lastIndex = end;
    const source = text.slice(start, end);
    // Keep an index embedded in a word (e.g. pass[1234]word) with its
    // surrounding prose during both detection and copy matching.
    if (/^\[\d+\]$/.test(source) && /[\w-]/.test(text[end] ?? "")) continue;
    yield { start, end, inspect: readDocument(source) };
  }
}

// Ask about positions in ascending order. A string that never closes is read once, since the
// escaped quotes inside it can't open one that does.
function stringEnds(text: string) {
  let unclosedUntil = 0;
  return (start: number) => {
    if (start < unclosedUntil) return undefined;
    const end = endOf(/"(?:\\.|[^"\\])*/y, text, start);
    if (text[end] === '"') return end + 1;
    unclosedUntil = end;
    return undefined;
  };
}

function readDocument(input: string) {
  const errors: ParseError[] = [];
  let root: Node | undefined;
  try {
    root = parseTree(input, errors, { disallowComments: true });
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return async () => [omission(input)];
  }
  if (!root || errors.length) return undefined;
  return (scan: Scan, field = rootField) => inspectFields(input, root, scan, field);
}
