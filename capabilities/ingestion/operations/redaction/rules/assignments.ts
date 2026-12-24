import { cookieHeader } from "../../../core/redaction/cookies.ts";
import type { Detection } from "../../../core/redaction/engine.ts";
import { matchAt } from "../spans.ts";
import { authorization } from "./authorization.ts";
import { credentialLabels, isAuthorization, isRequestCookie, isResponseCookie } from "./labels.ts";
import { valueAt, valueDetections } from "./values.ts";

export function* assignments(text: string, remaining: string): Generator<Detection> {
  for (const { label, kind, separator, start, wrapper } of credentialLabels(text)) {
    const header = headerText(text, start, wrapper);
    const isHeader = separator === ":";
    if (isAuthorization(label)) {
      yield* authorization(header, remaining, start, wrapper);
      if (isHeader) continue;
    }
    if (isHeader && (isRequestCookie(label) || isResponseCookie(label)))
      yield* cookieHeader(header, start, isResponseCookie(label));
    const value = assignedValue(header, remaining, start, wrapper);
    if (value) yield* valueDetections(text, value, kind);
  }
}

// A quoted header can be followed by more command arguments. Keep those
// out of the credential even for headers that normally consume a whole line.
function headerText(text: string, start: number, wrapper?: string) {
  if ((wrapper !== '"' && wrapper !== "'") || text[start] === wrapper) return text;
  const body =
    wrapper === '"' ? /(?:\\.|[^"\\\r\n])*"(?=$|[\s|&;<>])/y : /[^'\r\n]*'(?=$|[\s|&;<>])/y;
  const quoted = matchAt(body, text, start);
  return quoted ? text.slice(0, start + quoted[0].length - 1) : text;
}

function assignedValue(text: string, remaining: string, start: number, wrapper?: string) {
  // A bare password may contain a JSON-looking array. A document at
  // the start of the value belongs to the field traversal instead.
  const input = start < text.length && remaining[text.length] === "[" ? remaining : text;
  return valueAt(input, remaining, start, /[^\s,;&}]+/y, wrapper);
}
