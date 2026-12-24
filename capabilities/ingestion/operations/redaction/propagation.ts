import { Predicate } from "effect";
import { resultBlocks, projectBlocks, decodeUrlPart, passcodeCopies } from "./context.ts";
import { documentCursor, documents, type DocumentRange } from "./embedded.ts";
import { classify, type Detection } from "../../core/redaction/engine.ts";
import type { FieldContext } from "../../core/redaction/fields.ts";

export type OriginalField = {
  text: string;
  context: FieldContext;
  scalar?: boolean;
  detections: Detection[];
};
type Copy = "credential-copy" | "possible-copy";
type Match = "literal" | "identifier" | "field";
type Values = Map<string, { kind: Copy; match: Match }>;
const literalCredential = { kind: "credential-copy", match: "literal" } as const;

function copyMatch(value: string): Match {
  // Count code points, including supplementary characters and newlines.
  if (/^.{4}/su.test(value)) return "literal";
  // Include the ASCII punctuation that Unicode classifies as symbols.
  return /^[\p{P}\s$+<=>^`|~]+$/u.test(value) ? "field" : "identifier";
}

const identifierCharacter = /[\p{L}\p{N}\p{M}_-]/u;
function touchesIdentifier(text: string, start: number, end: number) {
  // A single adjacent code point may occupy two UTF-16 code units.
  const before = Array.from(text.slice(Math.max(0, start - 2), start)).at(-1) ?? "";
  const after = Array.from(text.slice(end, end + 2))[0] ?? "";
  return identifierCharacter.test(before) || identifierCharacter.test(after);
}

function copyOf(detection: Detection) {
  const decision = classify(detection);
  if (decision?.category === "credential")
    return decision.possible ? "possible-copy" : "credential-copy";
  return undefined;
}

// Projected intervals include the source escapes. Recover their exact
// decoded value for matching, never for public metadata.
function decoded(encoded: string, depth = 0) {
  let value = encoded;
  for (let i = 0; i < depth; i++) {
    try {
      const plain: unknown = JSON.parse('"' + value + '"');
      if (typeof plain !== "string") throw new Error();
      value = plain;
    } catch {
      throw new Error("Cannot decode credential location");
    }
  }
  return value;
}

// A client can echo the original query value or the decoded signature,
// sometimes without its trailing base64 padding.
function indexSignature(values: Values, value: string) {
  for (const copy of new Set([value, decodeUrlPart(value)])) {
    // Mask short placeholders in place without replacing individual letters
    // or spaces throughout unrelated diagnostics and JSON field names.
    const unpadded = copy.replace(/(?:%3d|=){1,2}$/i, "");
    if (unpadded.trim().length < 4) continue;
    values.set(copy, literalCredential);
    values.set(unpadded, literalCredential);
  }
}

function enclosingFirst(a: Detection, b: Detection) {
  return a.start - b.start || b.end - a.end;
}

function indexValue(values: Values, value: string, kind: Copy) {
  if (!value || values.get(value)?.kind === "credential-copy") return;
  values.set(value, { kind, match: copyMatch(value) });
}

function indexField(values: Values, { text, detections }: OriginalField) {
  // An enclosing credential also confirms any suspected values inside it.
  let protectedUntil = 0;
  for (const detection of detections.toSorted(enclosingFirst)) {
    const kind = copyOf(detection);
    if (kind === "credential-copy") protectedUntil = Math.max(protectedUntil, detection.end);
    if (!kind) continue;
    const value = decoded(text.slice(detection.start, detection.end), detection.jsonDepth);
    if (detection.kind === "passcode") {
      for (const copy of passcodeCopies(value)) values.set(copy, literalCredential);
    } else if (detection.kind === "url-signature") {
      indexSignature(values, value);
    } else {
      indexValue(values, value, detection.end <= protectedUntil ? "credential-copy" : kind);
    }
  }
}

// Each pass visits matches in source order. Skip documents behind the match,
// and allow it to cover one or more complete documents.
function documentBoundaries(ranges: DocumentRange[]) {
  const atStart = documentCursor(ranges);
  const atEnd = documentCursor(ranges);
  return function splitsDocument(start: number, end: number) {
    const first = atStart(start);
    if (first && first.start < start) return true;
    const last = atEnd(end);
    return last !== undefined && last.start < end;
  };
}

// Match complete literal values across prose and whole documents, but
// never split a JSON escape. Document interiors are visited decoded below.
function literals(text: string, values: Values, ranges: DocumentRange[], found: Detection[]) {
  for (const [value, { kind, match }] of values) {
    if (match === "field") continue;
    const splitsDocument = documentBoundaries(ranges);
    for (let start = text.indexOf(value); start !== -1; start = text.indexOf(value, start + 1)) {
      const end = start + value.length;
      if (splitsDocument(start, end)) continue;
      if (match === "identifier" && touchesIdentifier(text, start, end)) continue;
      found.push({ kind, start, end });
    }
  }
}

function exact(text: string, values: Values): Detection[] {
  const kind = values.get(text)?.kind;
  return kind ? [{ kind, start: 0, end: text.length }] : [];
}

// A punctuation-only MCP block may be a whole field or part of the syntax
// of a document spanning several blocks. Inspect document contents decoded.
function fieldCopies(
  blocks: string[],
  values: Values,
  ranges: DocumentRange[],
  found: Detection[],
) {
  const splitsDocument = documentBoundaries(ranges);
  let start = 0;
  for (const block of blocks) {
    const end = start + block.length;
    const rule = values.get(block);
    if (rule?.match === "field" && !splitsDocument(start, end))
      found.push({ kind: rule.kind, start, end });
    start = end + 1;
  }
}

async function copies(input: string | string[], values: Values, depth = 0): Promise<Detection[]> {
  const text = typeof input === "string" ? input : input.join("\n");
  const found: Detection[] = [];
  if (!text || depth > 12) return found;
  const ranges = [];
  for (const doc of documents(text)) {
    ranges.push({ start: doc.start, end: doc.end });
    const matches = await doc.inspect(async (value, _label, numeric) =>
      numeric ? exact(value, values) : copies(value, values, depth + 1),
    );
    for (const span of matches)
      found.push({ ...span, start: doc.start + span.start, end: doc.start + span.end });
  }
  fieldCopies(typeof input === "string" ? [input] : input, values, ranges, found);
  literals(text, values, ranges, found);
  return found;
}

function applyCopies({ detections }: OriginalField, matches: Detection[]) {
  const original = new Set(detections.map((d) => [d.start, d.end, copyOf(d)].join("/")));
  for (const match of matches) {
    if (!original.has([match.start, match.end, match.kind].join("/"))) detections.push(match);
  }
}

// Project a copy spanning multiple text blocks back to every affected block.
async function blockCopies(fields: OriginalField[], values: Values) {
  const blocks = fields.map((f) => f.text);
  const spans = projectBlocks(blocks, await copies(blocks, values));
  for (const [i, field] of fields.entries()) {
    const matches = spans[i];
    if (!matches) throw new Error("Missing redactions for a text block");
    applyCopies(field, matches);
  }
}

function masked(text: string, span: Detection) {
  const start = text.lastIndexOf("[", span.start);
  if (start < 0) return false;
  return ["[REDACTED]", "[OMITTED]", "[non-text content omitted]"].some(
    (marker) => span.end <= start + marker.length && text.startsWith(marker, start),
  );
}

// A possible prior disclosure warrants a warning even when the new preview
// preserves a short substring. Discard this literal index before review.
export class DisclosureCheck {
  readonly #credentials: Values = new Map();

  collect(values: Values) {
    for (const value of values.keys()) this.#credentials.set(value, literalCredential);
  }

  async #visible(text: string) {
    const matches = await copies(text, this.#credentials);
    return matches.some((span) => span.kind === "credential-copy" && !masked(text, span));
  }

  readonly matches = async (text: string, feedback: boolean) => {
    if (!this.#credentials.size) return false;
    if (await this.#visible(text)) return true;
    if (!feedback) return false;
    // A copy may span adjacent MCP text blocks. Feedback with both
    // a result and an error wraps the result one level deeper.
    const payload: unknown = JSON.parse(text);
    const result =
      Predicate.isObject(payload) && !("content" in payload) && "error" in payload
        ? payload["result"]
        : payload;
    const blocks = resultBlocks(result);
    return blocks.length > 1 && this.#visible(blocks.map((block) => block.text).join("\n"));
  };

  [Symbol.dispose]() {
    this.#credentials.clear();
  }
}

// A single, session-local index makes the result independent of Record order.
// Keep direct reasons at the original locations, upgrading suspicions if needed.
export async function propagate(scopes: OriginalField[][], disclosure?: DisclosureCheck) {
  const values: Values = new Map();
  for (const field of scopes.flat()) indexField(values, field);
  disclosure?.collect(values);
  if (!values.size) return;
  for (const fields of scopes) {
    const first = fields[0];
    if (!first) continue;
    if (fields.length === 1) {
      if (
        first.detections.some(
          (d) => d.kind === "uninspectable" && d.start === 0 && d.end === first.text.length,
        )
      )
        continue;
      applyCopies(
        first,
        first.scalar ? exact(first.text, values) : await copies(first.text, values),
      );
    } else {
      await blockCopies(fields, values);
    }
  }
}
