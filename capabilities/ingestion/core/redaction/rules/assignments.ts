import { cookieHeaders } from "./cookies.ts";
import type { Detection } from "../engine.ts";
import { cookieKind, isCookieSetting } from "../fields.ts";
import { endOf, type Kind } from "../spans.ts";
import { authorization } from "./authorization.ts";
import { credentialLabels, isAuthorization, isCookieHeader } from "./labels.ts";
import {
  startReading,
  valueAt,
  valueDetections,
  type Value,
  type ValuePosition,
} from "./values.ts";

export function* assignments(text: string, remaining: string): Generator<Detection> {
  const labels = [...credentialLabels(text)];
  const untilClosingQuote = closingQuotes(text);
  const headerDetections = headers(text, labels);
  const values = nestedValues(text, /[\s,;&}]/);
  const progress = startReading();

  for (const [index, current] of labels.entries()) {
    const { label, kind, separator, start, wrapper, isArgument } = current;
    const quoted = untilClosingQuote(start, wrapper);
    const next = labels[index + 1];
    const position = { text: quoted.text, remaining, start, wrapper, progress, next };
    yield* headerDetections(current, position, index);
    if (separator === ":" && isAuthorization(label)) continue;

    const value = assignedValue(values.own(position));
    if (!value || isCookieSetting(label, text.slice(value.start, value.end))) continue;
    values.note(value);
    yield* valueDetections(text, value, kind);
    if (isArgument && quoted.closes) yield* wholeArgument(position, value, kind);
  }
}

type Label = ReturnType<typeof credentialLabels> extends Generator<infer Found> ? Found : never;

const opensCookieHeader = ({ label, separator }: Label) =>
  separator === ":" && isCookieHeader(label);

function headers(text: string, labels: readonly Label[]) {
  const nextCookies = followingCookieHeaders(labels);
  const cookieHeader = cookieHeaders(text);
  const authorizations = nestedValues(text, /[\r\n]/);

  return function* (current: Label, position: ValuePosition, index: number) {
    if (isAuthorization(current.label)) {
      authorizations.note(yield* authorization(authorizations.own(position)));
    }
    if (opensCookieHeader(current)) {
      const response = cookieKind(current.label) === "response";
      const next = nextCookies[index] ?? text.length;
      yield* cookieHeader({ start: current.start, end: position.text.length, next, response });
    }
  };
}

/** Where the next cookie header after each label begins. */
function followingCookieHeaders(labels: readonly Label[]) {
  let next: number | undefined;
  return labels
    .toReversed()
    .map((label) => {
      const following = next;
      if (opensCookieHeader(label)) next = label.index;
      return following;
    })
    .toReversed();
}

/**
 * In token=a.token=b.token=c, the first value holds the others. Once a bare value reached a
 * character that ends any of them, each of those only needs to reach the next label. A long run
 * would otherwise be read to its end from every label.
 */
function nestedValues(text: string, terminator: RegExp) {
  let maskedUpTo = 0;
  return {
    own(position: ValuePosition): ValuePosition {
      const { next } = position;
      if (!next || next.start > maskedUpTo) return position;
      return { ...position, text: position.text.slice(0, next.index).trimEnd() };
    },
    note(value: Value | undefined) {
      if (!value?.bare) return;
      const { after } = value;
      if (after >= text.length || terminator.test(text.charAt(after)))
        maskedUpTo = Math.max(maskedUpTo, after);
    },
  };
}

// In curl -d "password=two words", the value can hold spaces and commas. The
// shorter value stays detected too, since the rest may be ordinary words.
function* wholeArgument({ text, start }: ValuePosition, value: Value, kind: Kind) {
  if (value.start === start) yield { kind, start, end: nextAssignment(text, value.end) };
}

function nextAssignment(text: string, start: number) {
  // The lookbehind keeps a long run of spaces from being read again from each of them.
  const next = /(?<![\s,;&}])[\s,;&}]+(?:["']?[\w-]+["']?\s*[:=]|$)/g;
  next.lastIndex = start;
  return next.exec(text)?.index ?? text.length;
}

// In curl -H "Authorization: Bearer x" localhost, the header ends at the quote.
function closingQuotes(text: string) {
  const doubleQuote = nextDoubleQuotes(text);
  return (start: number, wrapper?: string) => {
    const isQuote = wrapper === '"' || wrapper === "'";
    if (!isQuote || text[start] === wrapper) return { text, closes: false };
    const end = wrapper === '"' ? doubleQuote(start) : endOf(/[^'\r\n]*/y, text, start);
    const closes = text[end] === wrapper && /^(?:$|[\s|&;<>])/.test(text.charAt(end + 1));
    return closes ? { text: text.slice(0, end), closes } : { text, closes };
  };
}

// Ask about positions in ascending order. Many labels can follow escaped quotes before the
// first one that isn't escaped, or the end of the line, so it's looked for once.
function nextDoubleQuotes(text: string) {
  let found = -1;
  return (start: number) => {
    if (start > found) found = endOf(/(?:\\.|[^"\\\r\n])*/y, text, start);
    return found;
  };
}

function assignedValue(position: ValuePosition) {
  const { text, remaining, start } = position;
  // A bare password may contain a JSON-looking array. A document at
  // the start of the value belongs to the field traversal instead.
  const continues = start < text.length && remaining[text.length] === "[";
  return valueAt({ ...position, text: continues ? remaining : text }, /[^\s,;&}]+/y);
}
