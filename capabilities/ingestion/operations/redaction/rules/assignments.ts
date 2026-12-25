import { cookieHeader } from "../../../core/redaction/cookies.ts";
import type { Detection } from "../../../core/redaction/engine.ts";
import { matchAt, type Kind } from "../spans.ts";
import { authorization } from "./authorization.ts";
import { credentialLabels, isAuthorization, isCookieHeader, isResponseCookie } from "./labels.ts";
import { valueAt, valueDetections, type Value, type ValuePosition } from "./values.ts";

export function* assignments(text: string, remaining: string): Generator<Detection> {
  for (const { label, kind, separator, start, wrapper, isArgument } of credentialLabels(text)) {
    const quoted = untilClosingQuote(text, start, wrapper);
    const position = { text: quoted.text, remaining, start, wrapper };
    const isHeader = separator === ":";

    if (isAuthorization(label)) yield* authorization(position);
    if (isHeader && isAuthorization(label)) continue;

    if (isHeader && isCookieHeader(label))
      yield* cookieHeader(position.text, start, isResponseCookie(label));

    const value = assignedValue(position);
    if (!value) continue;
    yield* valueDetections(text, value, kind);
    if (isArgument && quoted.closes) yield* wholeArgument(position, value, kind);
  }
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
function untilClosingQuote(text: string, start: number, wrapper?: string) {
  if ((wrapper !== '"' && wrapper !== "'") || text[start] === wrapper)
    return { text, closes: false };
  const quoted =
    wrapper === '"' ? /(?:\\.|[^"\\\r\n])*"(?=$|[\s|&;<>])/y : /[^'\r\n]*'(?=$|[\s|&;<>])/y;
  const match = matchAt(quoted, text, start);
  if (!match) return { text, closes: false };
  return { text: text.slice(0, start + match[0].length - 1), closes: true };
}

function assignedValue(position: ValuePosition) {
  const { text, remaining, start } = position;
  // A bare password may contain a JSON-looking array. A document at
  // the start of the value belongs to the field traversal instead.
  const continues = start < text.length && remaining[text.length] === "[";
  return valueAt({ ...position, text: continues ? remaining : text }, /[^\s,;&}]+/y);
}
