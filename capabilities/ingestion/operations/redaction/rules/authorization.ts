import type { Detection } from "../../../core/redaction/engine.ts";
import { captures, matchAt } from "../spans.ts";
import { valueAt, valueDetections, withAndWithoutPunctuation } from "./values.ts";

export function* authorization(
  text: string,
  remaining: string,
  start: number,
  wrapper?: string,
): Generator<Detection> {
  const scheme = matchAt(/(?:bearer|basic)\s+/iy, text, start)?.[0] ?? "";
  const line = /(?![\w-]+:)[^\r\n]+/y;
  const value = valueAt(text, remaining, start + scheme.length, line, wrapper);
  if (!value) return;
  yield* valueDetections(text, value, "credential");
  yield* foldedLines(remaining, value.after);
}

function foldedLines(text: string, start: number) {
  const fold = /[ \t]*(?:\r?\n)+[ \t]+([\w+./~-]+=*)[ \t]*(?=\r?\n|\(|$)/dgy;
  fold.lastIndex = start;
  return captures(text, fold, "credential");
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
