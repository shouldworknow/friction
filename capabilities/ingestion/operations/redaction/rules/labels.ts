import { requiredCapture } from "../../../core/redaction/captures.ts";
import { isCredential } from "../../../core/redaction/fields.ts";
import { matchAt } from "../spans.ts";

export function credentialKind(label: string) {
  if (isCredential(label)) return "credential";
  if (/^authentication$/i.test(label)) return "possible-credential";
  return undefined;
}

export function isAuthorization(label: string) {
  return /authorization$/i.test(label);
}

export function isRequestCookie(label: string) {
  return /^cookie$/i.test(label);
}

export function isResponseCookie(label: string) {
  return /^set-cookie$/i.test(label);
}

export function isCookie(label: string) {
  return isRequestCookie(label) || isResponseCookie(label);
}

const delimiterPattern = "(?<delimiter>(?<!`)`+|\\*{1,3}|_{1,3})";
const namePattern = String.raw`(?<name>api key|private key|pre[ -]?shared key|session id|[\w-]+?)`;
const labelQuotePattern = `(?<labelQuote>["'])`;

// Markdown can wrap the label, the label and colon, or the entire assignment.
const closedBeforePattern = String.raw`(?<closedBefore>\k<delimiter>)`;
const closedAfterPattern = String.raw`(?<closedAfter>\k<delimiter>(?=\s))`;

const assignmentLabel = new RegExp(
  String.raw`(?<![\w-])${delimiterPattern}?${namePattern}${labelQuotePattern}?${closedBeforePattern}?[ \t]*(?<separator>[:=])${closedAfterPattern}?\s*`,
  "gi",
);

export function* credentialLabels(text: string) {
  for (const match of text.matchAll(assignmentLabel)) {
    const parts = requiredCapture(match.groups);
    const label = withoutCookiePrefix(requiredCapture(parts["name"]));
    const kind = credentialKind(label);
    if (!kind) continue;

    const closesBeforeValue = [parts["closedBefore"], parts["closedAfter"]].some(Boolean);
    const opening = parts["delimiter"] ?? openingQuote(text, match.index, parts["labelQuote"]);
    const wrapper = closesBeforeValue ? undefined : opening;
    const value = valueStart(text, match.index + match[0].length, wrapper);
    const isArgument = !isCookie(label) && opensArgument(text, match.index);
    yield { label, kind, separator: parts["separator"], isArgument, ...value } as const;
  }
}

// Whether a quote before this position follows an option, as in curl -H "X-API-Key: value".
function opensArgument(text: string, start: number) {
  return /(?<![\w-])--?[\w-]+[ =]?["']$/.test(text.slice(Math.max(0, start - 40), start));
}

function withoutCookiePrefix(name: string) {
  return /\b(?:set-)?cookie$/i.exec(name)?.[0] ?? name;
}

// A quote around the label alone ("password": "value") does not wrap the assignment.
function openingQuote(text: string, labelStart: number, labelQuote?: string) {
  const before = text[labelStart - 1];
  return !labelQuote && (before === '"' || before === "'") ? before : undefined;
}

function valueStart(text: string, start: number, wrapper?: string) {
  // A quoted label can include the colon, as in "Authorization:" followed by the value.
  const closingQuote = matchAt(/(?<=[:=])["']\s+/y, text, start);
  if (closingQuote && text[start] === wrapper)
    return { start: start + closingQuote[0].length, wrapper: undefined };
  return { start, wrapper };
}

export function labelAwaitingValue(text: string) {
  for (const label of credentialLabels(text)) {
    if (/^(?:`+|['"]|\*{1,3})?$/.test(text.slice(label.start))) return label;
  }
  return undefined;
}
