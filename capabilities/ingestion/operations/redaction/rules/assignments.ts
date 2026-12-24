import { cookieHeader } from "../../../core/redaction/cookies.ts";
import type { Detection } from "../../../core/redaction/engine.ts";
import { matchAt } from "../spans.ts";
import { authorization } from "./authorization.ts";
import { credentialLabels, isAuthorization, isRequestCookie, isResponseCookie } from "./labels.ts";
import { valueAt, valueDetections, type ValuePosition } from "./values.ts";

export function* assignments(text: string, remaining: string): Generator<Detection> {
  for (const { label, kind, separator, start, wrapper } of credentialLabels(text)) {
    const position = { text: untilClosingQuote(text, start, wrapper), remaining, start, wrapper };
    const isHeader = separator === ":";

    if (isAuthorization(label)) yield* authorization(position);
    if (isHeader && isAuthorization(label)) continue;

    if (isHeader && (isRequestCookie(label) || isResponseCookie(label)))
      yield* cookieHeader(position.text, start, isResponseCookie(label));

    const value = assignedValue(position);
    if (value) yield* valueDetections(text, value, kind);
  }
}

// In curl -H "Authorization: Bearer x" localhost, the header ends at the quote.
function untilClosingQuote(text: string, start: number, wrapper?: string) {
  if ((wrapper !== '"' && wrapper !== "'") || text[start] === wrapper) return text;
  const quoted =
    wrapper === '"' ? /(?:\\.|[^"\\\r\n])*"(?=$|[\s|&;<>])/y : /[^'\r\n]*'(?=$|[\s|&;<>])/y;
  const match = matchAt(quoted, text, start);
  return match ? text.slice(0, start + match[0].length - 1) : text;
}

function assignedValue(position: ValuePosition) {
  const { text, remaining, start } = position;
  // A bare password may contain a JSON-looking array. A document at
  // the start of the value belongs to the field traversal instead.
  const continues = start < text.length && remaining[text.length] === "[";
  return valueAt({ ...position, text: continues ? remaining : text }, /[^\s,;&}]+/y);
}
