import type { Detection } from "../engine.ts";
import { captures, matchAt } from "../spans.ts";
import {
  valueAt,
  valueDetections,
  withAndWithoutPunctuation,
  type Value,
  type ValuePosition,
} from "./values.ts";

// On a later line, a name followed by a colon and a space is the next header.
const credentials = /(?!(?<=[\r\n]\s*)[\w-]+:(?:\s|$))[^\r\n]+/y;

/** Finds the credential of an authorization header, and returns the value that holds it. */
export function* authorization(position: ValuePosition): Generator<Detection, Value | undefined> {
  const { text, start } = position;
  const scheme = matchAt(/(?:bearer|basic)\s+/iy, text, start)?.[0] ?? "";
  const value = valueAt({ ...position, start: start + scheme.length }, credentials);
  if (!value) return undefined;
  yield* valueDetections(text, value, "credential");
  yield* foldedLines(position, value.after);
  return value;
}

function* foldedLines({ remaining, progress }: ValuePosition, start: number) {
  // A header on one of these lines is followed by the same lines, which are masked already.
  if (start < progress.foldedUpTo) return;
  const fold = /[ \t]*(?:\r?\n)+[ \t]+([\w+./~-]+=*)[ \t]*(?=\r?\n|\(|$)/dgy;
  fold.lastIndex = start;
  for (const line of captures(remaining, fold, "credential")) {
    progress.foldedUpTo = line.end;
    yield line;
  }
}

// In prose, look for base64 padding or the username/password separator
// so an ordinary word following a plan name can remain visible.
export function* basicTokens(text: string) {
  for (const span of captures(text, /\bbasic\s+([\w+/]+={0,2})/dgi, "credential")) {
    const token = text.slice(span.start, span.end);
    if (token.endsWith("=") || Buffer.from(token, "base64").includes(":")) yield span;
  }
}

export function* bearerTokens(text: string) {
  for (const span of captures(text, /\bbearer\s+([\w+./~-]+=*)/dgi, "credential"))
    yield* withAndWithoutPunctuation(text, span);
}
