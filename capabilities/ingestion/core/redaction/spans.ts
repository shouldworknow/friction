import { requiredCapture } from "./captures.ts";
import type { Detection } from "./engine.ts";

export type Kind = Exclude<Detection["kind"], "provider">;

export function shift(spans: readonly Detection[], offset: number): Detection[] {
  return spans.map((span) => ({ ...span, start: span.start + offset, end: span.end + offset }));
}

export function* captures(text: string, pattern: RegExp, kind: Kind): Generator<Detection> {
  for (const match of text.matchAll(pattern)) {
    const [start, end] = requiredCapture(match.indices?.[1]);
    yield { kind, start, end };
  }
}

export function matchAt(sticky: RegExp, text: string, position: number) {
  sticky.lastIndex = position;
  return sticky.exec(text) ?? undefined;
}

/** Where what a pattern matches at a position ends. The pattern has to match there, if only nothing. */
export function endOf(sticky: RegExp, text: string, position: number) {
  sticky.lastIndex = position;
  sticky.test(text);
  return sticky.lastIndex;
}
