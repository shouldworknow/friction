import { requiredCapture } from "../captures.ts";
import type { Detection } from "../engine.ts";
import { endOf, matchAt, type Kind } from "../spans.ts";

/** A bare value ends where its characters do. Any other ends at its closing mark. */
export type Value = { start: number; end: number; after: number; bare: boolean };

const quotedValues = [
  /"(?<value>(?:\\.|[^"\\])*)"/dy,
  /'(?<value>[^']*)'/dy,
  /(?<ticks>`+)(?!`)(?<value>[^\r\n]+?)(?<!`)\k<ticks>(?!`)/dy,
  /(?<stars>\*{1,3})(?!\*)(?<value>[^\r\n]+?)(?<!\*)\k<stars>(?=$|[\s,;&}.!?])/dy,
];

/**
 * What was read of a text already, so that a value inside another isn't read to its end again.
 * Ask for values in ascending order, and mask each one that's found.
 */
type Progress = {
  /** For each kind of mark, how far a search went without finding one that closes a value. */
  readonly unclosed: Map<string, number>;
  /** For each kind of mark, where the last value it wrapped ended. */
  readonly closed: Map<string, number>;
  /** Where the lines that continue an authorization header ended. */
  foldedUpTo: number;
};

export const startReading = (): Progress => ({
  unclosed: new Map(),
  closed: new Map(),
  foldedUpTo: 0,
});

// The text stops at the next JSON document. A quoted value can continue into what remains.
export type ValuePosition = {
  text: string;
  remaining: string;
  start: number;
  wrapper: string | undefined;
  progress: Progress;
  /** Where the label after this one begins, and where its value does. */
  next?: { index: number; start: number } | undefined;
};

export function valueAt(position: ValuePosition, bare: RegExp): Value | undefined {
  const { remaining, start, progress } = position;
  const mark = matchAt(/`+|\*+/y, remaining, start)?.[0];
  const next = mark && nextInside(position, mark);
  if (next) return valueBetween(remaining, start + mark.length, next.index);

  const quoted = quotedValue(position, mark);
  if (!quoted) return bareValue(position, bare);
  const [from, end] = requiredCapture(quoted.indices?.groups?.["value"]);
  if (from === end) return undefined;
  if (mark) progress.closed.set(mark, end);
  return { start: from, end, after: start + quoted[0].length, bare: false };
}

// In token=*a token=*b token=*c*, all three end at the last mark. The first masks the others,
// so each of those only needs to reach the next label.
function nextInside({ progress, next }: ValuePosition, mark: string) {
  return next && next.start < (progress.closed.get(mark) ?? 0) ? next : undefined;
}

function valueBetween(text: string, start: number, next: number) {
  const end = text.slice(0, next).trimEnd().length;
  return start < end ? { start, end, after: end, bare: false } : undefined;
}

function bareValue({ text, remaining, start, wrapper }: ValuePosition, bare: RegExp) {
  const match = matchAt(bare, text, start);
  if (!match) return undefined;
  const after = start + match[0].length;
  const end = wrapper ? unwrappedEnd(remaining, start, after, wrapper) : after;
  return { start, end, after, bare: true };
}

function quotedValue({ remaining, start, progress }: ValuePosition, mark: string | undefined) {
  if (mark && start < (progress.unclosed.get(mark) ?? 0)) return undefined;
  for (const pattern of quotedValues) {
    const quoted = matchAt(pattern, remaining, start);
    if (quoted) return quoted;
  }
  if (mark) progress.unclosed.set(mark, endOf(/[^\r\n]*/y, remaining, start));
  return undefined;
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
