import type { Detection } from "../../core/redaction/engine.ts";
import { documentSplitter, type DocumentRange } from "../../core/redaction/document-ranges.ts";
import { documents, nestingLimit } from "./embedded.ts";
import type { KnownSecrets } from "./known-secrets.ts";
import { shift } from "../../core/redaction/spans.ts";

export async function findCopies(
  blocks: string[],
  known: KnownSecrets,
  depth = 0,
): Promise<Detection[]> {
  const text = blocks.join("\n");
  if (!text || depth > nestingLimit) return [];

  const insideDocuments: Detection[][] = [];
  const ranges: DocumentRange[] = [];
  for (const { start, end, inspect } of documents(text)) {
    const copies = await inspect({
      text: (value) => findCopies([value], known, depth + 1),
      number: (value) => wholeCopy(value, known),
    });
    insideDocuments.push(shift(copies, start));
    ranges.push({ start, end });
  }
  return [
    ...insideDocuments.flat(),
    ...wholeBlockCopies(blocks, known, ranges),
    ...copiesWithin(text, known, ranges),
  ];
}

export function wholeCopy(text: string, known: KnownSecrets): Detection[] {
  const secret = known.get(text);
  return secret ? [{ kind: secret.kind, start: 0, end: text.length }] : [];
}

// A block of punctuation may be a secret, or syntax of a document that spans several blocks.
function* wholeBlockCopies(
  blocks: string[],
  known: KnownSecrets,
  ranges: DocumentRange[],
): Generator<Detection> {
  const splitsDocument = documentSplitter(ranges);
  let start = 0;
  for (const block of blocks) {
    const end = start + block.length;
    const secret = known.get(block);
    if (secret?.matches === "whole-field" && !splitsDocument(start, end))
      yield { kind: secret.kind, start, end };
    start = end + 1;
  }
}

function* copiesWithin(
  text: string,
  known: KnownSecrets,
  ranges: DocumentRange[],
): Generator<Detection> {
  for (const [value, { kind, matches }] of known) {
    if (matches === "whole-field") continue;
    const splitsDocument = documentSplitter(ranges);
    for (const { start, end } of occurrences(text, value)) {
      if (splitsDocument(start, end)) continue;
      if (matches === "whole-word" && !isWholeWord(text, start, end)) continue;
      yield { kind, ...wholeCharacters(text, start, end) };
    }
  }
}

function* occurrences(text: string, value: string) {
  for (let start = text.indexOf(value); start !== -1; start = text.indexOf(value, start + 1))
    yield { start, end: start + value.length };
}

/** Widens a range that starts or ends within a character, as a value that was cut off can. */
function wholeCharacters(text: string, start: number, end: number) {
  return {
    start: splitsCharacter(text, start) ? start - 1 : start,
    end: splitsCharacter(text, end) ? end + 1 : end,
  };
}

function splitsCharacter(text: string, offset: number) {
  return offset > 0 && (text.codePointAt(offset - 1) ?? 0) > 0xffff;
}

function isWholeWord(text: string, start: number, end: number) {
  // Two code units can hold one character, such as an emoji.
  const before = Array.from(text.slice(Math.max(0, start - 2), start)).at(-1) ?? "";
  const after = Array.from(text.slice(end, end + 2))[0] ?? "";
  const wordCharacter = /[\p{L}\p{N}\p{M}_-]/u;
  return !wordCharacter.test(before) && !wordCharacter.test(after);
}
