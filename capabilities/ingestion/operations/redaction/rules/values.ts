import { requiredCapture } from "../../../core/redaction/captures.ts";
import type { Detection } from "../../../core/redaction/engine.ts";
import { matchAt, type Kind } from "../spans.ts";

export type Value = { start: number; end: number; after: number };

const quotedValues = [
  /"(?<value>(?:\\.|[^"\\])*)"/dy,
  /'(?<value>[^']*)'/dy,
  /(?<ticks>`+)(?!`)(?<value>[^\r\n]+?)(?<!`)\k<ticks>(?!`)/dy,
  /(?<stars>\*{1,3})(?!\*)(?<value>[^\r\n]+?)(?<!\*)\k<stars>(?=$|[\s,;&}.!?])/dy,
];

// The text stops at the next JSON document. A quoted value can continue into what remains.
export type ValuePosition = {
  text: string;
  remaining: string;
  start: number;
  wrapper: string | undefined;
};

export function valueAt(
  { text, remaining, start, wrapper }: ValuePosition,
  bare: RegExp,
): Value | undefined {
  for (const pattern of quotedValues) {
    const quoted = matchAt(pattern, remaining, start);
    if (!quoted) continue;
    const [from, end] = requiredCapture(quoted.indices?.groups?.["value"]);
    return from === end ? undefined : { start: from, end, after: start + quoted[0].length };
  }
  const match = matchAt(bare, text, start);
  if (!match) return undefined;
  const after = start + match[0].length;
  return { start, end: wrapper ? unwrappedEnd(remaining, start, after, wrapper) : after, after };
}

function unwrappedEnd(text: string, start: number, end: number, wrapper: string) {
  const body = text.slice(start, end).replace(/[.!?]$/, "");
  // An odd run of backslashes escapes the quote inside the value.
  if (wrapper === '"' && /(?:^|[^\\])(?:\\\\)*\\"$/.test(body)) return end;
  return body.length > wrapper.length && body.endsWith(wrapper)
    ? start + body.length - wrapper.length
    : end;
}

export function valueDetections(text: string, { start, end, after }: Value, kind: Kind) {
  const span: Detection = { kind, start, end };
  const delimited = after !== end;
  return delimited ? [span] : withAndWithoutPunctuation(text, span);
}

// A sentence-ending mark may belong to a password. Mask the full match and
// also recognize a copy that was written without the punctuation.
export function withAndWithoutPunctuation(text: string, span: Detection): Detection[] {
  const { start, end } = span;
  if (end - start > 1 && /[.!?]/.test(text.charAt(end - 1)) && !/\S/.test(text.charAt(end)))
    return [span, { ...span, end: end - 1 }];
  return [span];
}
