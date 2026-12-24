import { requiredCapture } from "../../core/redaction/captures.ts";
import { cookieField, cookieHeader } from "../../core/redaction/cookies.ts";
import { Predicate } from "effect";
import { documentCursor, documents, type DocumentRange, type Scan } from "./embedded.ts";
import {
  childField,
  rootField,
  isCredential,
  type FieldContext,
} from "../../core/redaction/fields.ts";
import type { Detection } from "../../core/redaction/engine.ts";

// A quoted credential can extend beyond the current prose segment.
function valueAt(text: string, remaining: string, start: number, bare: RegExp, wrapper?: string) {
  const quoted =
    /"((?:\\.|[^"\\])*)"|'([^']*)'|(`+)(?!`)([^\r\n]+?)(?<!`)\3(?!`)|(\*{1,3})(?!\*)([^\r\n]+?)(?<!\*)\5(?=$|[\s,;&}.!?])/dy;
  quoted.lastIndex = start;
  const match = quoted.exec(remaining);
  if (match) {
    const parts = requiredCapture(match.indices);
    const [from, end] = requiredCapture(parts[1] ?? parts[2] ?? parts[4] ?? parts[6]);
    return { start: from, end, after: quoted.lastIndex };
  }
  bare.lastIndex = start;
  if (!bare.test(text)) return undefined;
  const after = bare.lastIndex;
  return { start, end: bareEnd(remaining, start, after, wrapper), after };
}

function bareEnd(remaining: string, start: number, end: number, wrapper?: string) {
  if (!wrapper) return end;
  const body = remaining.slice(start, end).replace(/[.!?]$/, "");
  // An odd run of backslashes escapes the quote inside the value.
  if (wrapper === '"' && /(?:^|[^\\])(?:\\\\)*\\"$/.test(body)) return end;
  return body.length > wrapper.length && body.endsWith(wrapper)
    ? start + body.length - wrapper.length
    : end;
}

function authorization(text: string, remaining: string, offset: number, wrapper?: string) {
  const scheme = /(?:bearer|basic)\s+/iy;
  scheme.lastIndex = offset;
  const at = scheme.test(text) ? scheme.lastIndex : offset;
  const value = valueAt(text, remaining, at, /(?![\w-]+:)[^\r\n]+/y, wrapper);
  if (!value || value.start === value.end) return [];
  const { start, end, after } = value;
  const match = { kind: "credential", start, end } as const;
  const found: Detection[] = after === end ? proseValue(text, match) : [match];
  const fold = /[ \t]*(?:\r?\n)+[ \t]+([\w+./~-]+=*)[ \t]*(?=\r?\n|\(|$)/dy;
  fold.lastIndex = after;
  for (let next = fold.exec(remaining); next; next = fold.exec(remaining)) {
    const [from, to] = requiredCapture(next.indices?.[1]);
    found.push({ kind: "credential", start: from, end: to });
  }
  return found;
}

function labelKind(label: string) {
  if (isCredential(label)) return "credential";
  if (/^authentication$/i.test(label)) return "possible-credential";
  return undefined;
}

// A quoted header can be followed by more command arguments. Keep those
// out of the credential even for headers that normally consume a whole line.
function headerText(text: string, start: number, wrapper?: string) {
  if ((wrapper !== '"' && wrapper !== "'") || text[start] === wrapper) return text;
  const body =
    wrapper === '"' ? /(?:\\.|[^"\\\r\n])*"(?=$|[\s|&;<>])/y : /[^'\r\n]*'(?=$|[\s|&;<>])/y;
  body.lastIndex = start;
  return body.test(text) ? text.slice(0, body.lastIndex - 1) : text;
}

// A quote around the label alone ("password": "value") does not wrap the assignment.
// Check the character before the label so a quote can directly follow a curl flag.
function openingQuote(text: string, index: number, labelQuote?: string) {
  const char = text[index - 1];
  return !labelQuote && (char === '"' || char === "'") ? char : undefined;
}

function assignmentStart(text: string, start: number, wrapper?: string) {
  // A quoted label can include the colon, as in "Authorization:" followed by the value.
  const closingQuote = /(?<=[:=])["']\s+/y;
  closingQuote.lastIndex = start;
  if (text[start] === wrapper && closingQuote.test(text))
    return { start: closingQuote.lastIndex, wrapper: undefined };
  return { start, wrapper };
}

// Markdown can wrap the label, the label and colon, or the entire assignment.
function* labels(text: string) {
  const pattern =
    /(?<![\w-])((?<!`)`+|\*{1,3}|_{1,3})?(api key|private key|pre[ -]?shared key|session id|[\w-]+?)(["'])?(\1)?[ \t]*([:=])(\1(?=\s))?\s*/gi;
  for (const match of text.matchAll(pattern)) {
    const [, delimiter, rawName, labelQuote, before, separator, after] = match;
    const name = requiredCapture(rawName);
    const label = /\b(?:set-)?cookie$/i.exec(name)?.[0] ?? name;
    const kind = labelKind(label);
    if (!kind) continue;
    const wrapper =
      before || after ? undefined : (delimiter ?? openingQuote(text, match.index, labelQuote));
    yield {
      label,
      kind,
      separator,
      ...assignmentStart(text, match.index + match[0].length, wrapper),
    } as const;
  }
}

function pendingLabel(prefix: string) {
  for (const match of labels(prefix)) {
    if (/^(?:`+|['"]|\*{1,3})?$/.test(prefix.slice(match.start))) return match;
  }
  return undefined;
}

// A sentence-ending mark may belong to a password. Mask the full match and
// also recognize a copy that was written without the punctuation.
function proseValue(text: string, match: Detection): Detection[] {
  const { start, end } = match;
  if (end - start > 1 && /[.!?]/.test(text.charAt(end - 1)) && !/\S/.test(text.charAt(end)))
    return [match, { ...match, end: end - 1 }];
  return [match];
}

function assignmentValue(text: string, remaining: string, start: number, wrapper?: string) {
  // A bare password may contain a JSON-looking array. A document at
  // the start of the value belongs to the field traversal instead.
  const input = start < text.length && remaining[text.length] === "[" ? remaining : text;
  const value = valueAt(input, remaining, start, /[^\s,;&}]+/y, wrapper);
  if (!value || value.start === value.end) return undefined;
  return value;
}

function assignments(text: string, remaining: string) {
  const found: Detection[] = [];
  for (const { label, kind, wrapper, separator, start } of labels(text)) {
    const header = headerText(text, start, wrapper);
    if (/authorization$/i.test(label)) {
      found.push(...authorization(header, remaining, start, wrapper));
      if (separator === ":") continue;
    }
    if (/^(set-)?cookie$/i.test(label) && separator === ":")
      found.push(...cookieHeader(header, start, /^set-/i.test(label)));
    const value = assignmentValue(header, remaining, start, wrapper);
    if (!value) continue;
    const span: Detection = { kind, start: value.start, end: value.end };
    found.push(...(value.after === value.end ? proseValue(text, span) : [span]));
  }
  return found;
}

export function decodeUrlPart(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    // Malformed percent escapes still need literal matching.
    return value;
  }
}

// Signature labels also occur in public metadata. Decode only the parameter
// name here and keep the original value offsets, including encoded padding.
function signedParameters(text: string) {
  const found: Detection[] = [];
  const names = /(?:\?|&(?:amp;)?)([\w%.-]+)=(?:[ \t]*\r?\n[ \t]*)?/gi;
  const value = /(?!\[(?:REDACTED|OMITTED)\])[^\s?&#"'<>\x60\])}\\|“”‘’]+/y;
  for (const match of text.matchAll(names)) {
    const name = decodeUrlPart(requiredCapture(match[1]));
    if (!/^(?:sig|signature|x-(?:amz|goog)-signature)$/i.test(name)) continue;
    const start = match.index + match[0].length;
    value.lastIndex = start;
    if (!value.test(text)) continue;
    const end = signatureEnd(text, start, value.lastIndex, match[0].includes("\n"));
    if (end > start) found.push({ kind: "url-signature", start, end });
  }
  return found;
}

function signatureEnd(text: string, start: number, limit: number, wrapped: boolean) {
  let end = limit;
  if (end < text.length && !/\s/.test(text.charAt(end))) return end;
  // A line break may continue the URL or introduce a diagnostic.
  if (wrapped && /^[a-z]{1,16}:?$/i.test(text.slice(start, end)) && /[ \t]/.test(text.charAt(end)))
    return start;
  while (end > start && /[.,;:!?]/.test(text.charAt(end - 1))) end--;
  return end;
}

// Require an explicit authentication cue next to the digits. An SMS
// can also mention an error code, request ID or expiry in the same line.
const passcodeLabel =
  /(?:[th]?otp(?:[ _-]?code)?|passcode|one[ _\u2010\u2011-]?time[ _-]?(?:passcode|password|code)|(?:2fa|mfa|authentication|verification|sign[ _\u2010\u2011-]?in|login|sms)[ _-]?code)/
    .source;
const separators = [" ", "\u00a0", "\u202f", "\u2010", "\u2011", "-"];
const digitSeparator = "[" + separators.join("") + "]";
const passcodeDigits = String.raw`(?:\d{3}${digitSeparator}\d{3}|\d{4}${digitSeparator}\d{4}|\d{4,8})`;

// The displayed SMS and the submitted value may group the same digits differently.
export function passcodeCopies(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 6 && digits.length !== 8) return [value];
  const half = digits.length / 2;
  const grouped = separators.map((s) => digits.slice(0, half) + s + digits.slice(half));
  return [digits, ...grouped];
}

const passcodeField = new RegExp("^" + passcodeLabel + "$", "i");
const passcodeValue = new RegExp(String.raw`^\s*(${passcodeDigits})\s*$`, "d");
const codeAfterLabel = new RegExp(
  String.raw`\b${passcodeLabel}\b[)"'\x60]?(?:\s+(?:is|was)\b)?(?:\s*[:=]\s*|\s+)["'\x60‘“*]{0,2}(${passcodeDigits})\b`,
  "dgi",
);
const codeBeforeLabel = new RegExp(
  String.raw`\b(${passcodeDigits})["'\x60’”*]{0,2}\s+(?:is|as)\s+(?:(?:your|the)\s+)?${passcodeLabel}\b`,
  "dgi",
);

function passcodes(text: string) {
  const found: Detection[] = [];
  for (const pattern of [codeAfterLabel, codeBeforeLabel]) {
    for (const match of text.matchAll(pattern)) {
      const [start, end] = requiredCapture(match.indices?.[1]);
      found.push({ kind: "passcode", start, end });
    }
  }
  return found;
}

function credentialPatterns(text: string) {
  const found: Detection[] = [];
  // In prose, look for base64 padding or the username/password separator
  // so an ordinary word following a plan name can remain visible.
  for (const match of text.matchAll(/\bbasic\s+([\w+/]+={0,2})/dgi)) {
    const token = requiredCapture(match[1]);
    if (token.endsWith("=") || Buffer.from(token, "base64").includes(0x3a)) {
      const [start, end] = requiredCapture(match.indices?.[1]);
      found.push({ kind: "credential", start, end });
    }
  }
  for (const pattern of [
    /:\/\/([^/\s@]+)@/dg,
    /:\/\/[^/:\s@]*:([^/\s@]+)@/dg,
    /\bbearer\s+([\w+./~-]+=*)/dgi,
  ]) {
    for (const match of text.matchAll(pattern)) {
      const [start, end] = requiredCapture(match.indices?.[1]);
      found.push(...proseValue(text, { kind: "credential", start, end }));
    }
  }
  return found;
}

function codeField(text: string, label: string): Detection[] {
  if (passcodeField.test(label)) {
    const span = passcodeValue.exec(text)?.indices?.[1];
    if (span) return [{ kind: "passcode", start: span[0], end: span[1] }];
  }
  if (
    !/^(?:invite|invitation|join)[ _-]?code$/i.test(label) ||
    !/^[a-z0-9][\w.-]{2,}[a-z0-9]$/i.test(text)
  )
    return [];
  return [{ kind: "invitation-code", start: 0, end: text.length }];
}

export function numericContext(text: string, field: FieldContext): Detection[] {
  const found = field.flatMap((label) => codeField(text, label));
  for (const label of field) {
    const kind = labelKind(label);
    if (kind) found.push({ kind, start: 0, end: text.length });
  }
  return found;
}

// An invitation may grant access or just identify a team. Require a
// label and a plausible code so ordinary discussion remains readable.
function invitationCodes(text: string) {
  const found: Detection[] = [];
  const pattern =
    /(?<![\w-])(?:invite|invitation|join)[ _-]?code\b["']?(?:\s*([:=])\s*|\s+(?:(?:of|is|was)\s+)?)(["'\x60“‘]?)([a-z0-9][\w.-]{2,}[a-z0-9])/dgi;
  for (const match of text.matchAll(pattern)) {
    const [, separator, quote, value] = match;
    if (!quote && separator !== "=" && !/\d|[A-Z][._-][A-Z]/.test(requiredCapture(value))) continue;
    const [start, end] = requiredCapture(match.indices?.[3]);
    found.push({ kind: "invitation-code", start, end });
  }
  return found;
}

function prose(text: string, remaining: string): Detection[] {
  const found = [
    ...invitationCodes(text),
    ...assignments(text, remaining),
    ...credentialPatterns(text),
    ...passcodes(text),
    ...signedParameters(text),
  ];
  const logins = new Set(
    [...text.matchAll(/:\/\/[^/\s@]+@/g)].map((m) => m.index + m[0].length - 1),
  );
  for (const match of text.matchAll(/(?<![\w.+%-])[\w.+%-]+@[\w.-]+\.[a-z]{2,}/gi)) {
    if (logins.has(match.index + match[0].indexOf("@"))) continue;
    found.push({ kind: "email", start: match.index, end: match.index + match[0].length });
  }
  for (const match of text.matchAll(
    /(?:\/(?:Users|home)\/|[A-Za-z]:[\\/]Users[\\/]|~\/)[^\s"'<>]+/g,
  )) {
    found.push({ kind: "home", start: match.index, end: match.index + match[0].length });
  }
  return found;
}

function keys(text: string, ranges: DocumentRange[]) {
  const found: Detection[] = [];
  const advance = documentCursor(ranges);
  function containing(position: number) {
    const candidate = advance(position);
    return candidate && candidate.start <= position ? candidate.end : undefined;
  }
  for (const key of text.matchAll(
    /-----BEGIN [\w ]*PRIVATE KEY-----[\s\S]*?(?:-----END [\w ]*PRIVATE KEY-----|$)/g,
  )) {
    // Decoded strings own markers inside their documents. Carry an open key
    // into later blocks without slicing through a JSON string or escape.
    let start = key.index,
      end = start + key[0].length;
    start = containing(start) ?? start;
    end = containing(end - 1) ?? end;
    if (start < end) found.push({ kind: "credential", start, end });
  }
  return found;
}

function fieldDetections(text: string, label: string) {
  const found = codeField(text, label);
  const kind = labelKind(label);
  if (/^(set-)?cookie$/i.test(label)) {
    found.push(...cookieField(text, /^set-/i.test(label)));
  } else if (kind) {
    found.push({ kind, start: 0, end: text.length });
  }
  if (/authorization$/i.test(label)) {
    const token = /^\s*(?:Bearer|Basic)\s+([^\s,;]+)/di.exec(text)?.indices?.[1];
    if (token) found.push({ kind: "credential", start: token[0], end: token[1] });
  }
  return found;
}

type ProviderScan = (text: string) => Promise<Detection[]>;

async function inspect(
  text: string,
  field: FieldContext,
  depth: number,
  provider?: ProviderScan,
): Promise<Detection[]> {
  if (!text) return [];
  const found = field.flatMap((label) => fieldDetections(text, label));
  if (depth > 12) return [...found, { kind: "uninspectable", start: 0, end: text.length }];
  if (depth && provider) found.push(...(await provider(text)));
  const scan: Scan = async (value, member, numeric) =>
    numeric ? numericContext(value, member) : inspect(value, member, depth + 1, provider);
  // Request cookie pairs already have their own rules for short values.
  // Inspect embedded documents without treating each pair as an assignment.
  return scanParts(text, found, scan, field);
}

async function scanParts(text: string, found: Detection[], scan: Scan, field: FieldContext) {
  const scanText = field.some((label) => /^cookie$/i.test(label)) ? signedParameters : prose;
  function add(spans: Detection[], offset: number) {
    for (const span of spans)
      found.push({ ...span, start: span.start + offset, end: span.end + offset });
  }
  const ranges = [];
  let cursor = 0;
  for (const doc of documents(text)) {
    ranges.push({ start: doc.start, end: doc.end });
    const prefix = text.slice(cursor, doc.start);
    add(scanText(prefix, text.slice(cursor)), cursor);
    const pending = pendingLabel(prefix);
    if (pending) found.push({ kind: pending.kind, start: doc.start, end: doc.end });
    // The outer mask controls rendering. Keep nested detections so copies
    // of individual values elsewhere in the session are protected too.
    // A serialized list has no member names of its own. In a serialized
    // object, use its own labels so a diagnostic isn't indexed as a secret.
    const parent =
      cursor === 0 && text[doc.start] === "[" && !prefix.trim() && !text.slice(doc.end).trim()
        ? field
        : rootField;
    add(await doc.inspect(scan, pending ? [pending.label] : parent), doc.start);
    cursor = doc.end;
  }
  const tail = text.slice(cursor);
  add(scanText(tail, tail), cursor);
  add(keys(text, ranges), 0);
  return found;
}

export function detectContext(
  text: string,
  field: string | FieldContext = rootField,
  provider?: ProviderScan,
) {
  return inspect(text, typeof field === "string" ? [field] : field, 0, provider);
}

export async function detectBlocks(blocks: string[], provider?: ProviderScan) {
  return projectBlocks(blocks, await inspect(blocks.join("\n"), rootField, 0, provider));
}

export function projectBlocks(blocks: string[], detections: Detection[]) {
  const spans = detections.toSorted((a, b) => a.start - b.start);
  let offset = 0;
  const ranges = blocks.map((block) => {
    const start = offset;
    const end = start + block.length;
    offset = end + 1;
    const matches: Detection[] = [];
    return { start, end, matches };
  });

  let first = 0;
  for (const span of spans) {
    let block = ranges[first];
    while (block && block.end <= span.start) block = ranges[++first];
    for (let i = first; block && block.start < span.end; block = ranges[++i]) {
      const start = Math.max(0, span.start - block.start);
      const end = Math.min(block.end, span.end) - block.start;
      if (end > start) block.matches.push({ ...span, start, end });
    }
  }
  return ranges.map((block) => block.matches);
}

export function resultBlocks(payload: unknown) {
  if (!Predicate.isObject(payload) || !Array.isArray(payload["content"])) return [];
  return payload["content"].flatMap((item: unknown) => {
    if (
      !Predicate.isObject(item) ||
      typeof item["text"] !== "string" ||
      typeof item["type"] !== "string" ||
      !/^text$/i.test(item["type"])
    )
      return [];
    return [{ block: item, text: item["text"] }];
  });
}

export function memberField(object: Record<string, unknown>, key: string, parent: FieldContext) {
  const alias = object["name"] ?? object["key"];
  return childField(parent, key === "value" && typeof alias === "string" ? alias : key);
}
