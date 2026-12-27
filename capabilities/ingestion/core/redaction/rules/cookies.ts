import { requiredCapture } from "../captures.ts";
import type { Detection } from "../engine.ts";
import { endOf } from "../spans.ts";

type CookieHeader = { start: number; end: number; next: number; response: boolean };

/**
 * Masks the cookie headers of a text. Ask about them in ascending order, with where each one's
 * text ends and where the next header begins. One inside another is already masked, so only its
 * own values are added, unless it's the last and can be masked whole.
 */
export function cookieHeaders(text: string) {
  let linesEnd = 0;
  let maskedUpTo = 0;
  let insideRequest = false;

  return ({ start, end, next, response }: CookieHeader): Detection[] => {
    if (start >= linesEnd) {
      linesEnd = endOf(/(?:[^\r\n]+(?:\r?\n[ \t]+[\w-]+=[^\r\n]*)*)?/y, text, start);
      insideRequest = false;
    }
    insideRequest ||= !response;

    const headerEnd = Math.min(end, linesEnd);
    const values = text.slice(start, Math.min(headerEnd, next));
    const found = cookieValues(values, !insideRequest, start);
    if (headerEnd <= maskedUpTo && next < headerEnd) return found;
    maskedUpTo = Math.max(maskedUpTo, headerEnd);
    return [...cookieMasks(text.slice(start, headerEnd), response, start), ...found];
  };
}

export function cookieField(field: string, response: boolean): Detection[] {
  return [...cookieMasks(field, response, 0), ...cookieValues(field, response, 0)];
}

function cookieMasks(field: string, response: boolean, offset: number) {
  if (!field) return [];
  const attributesKept = response ? maskAroundAttributes(field, offset) : undefined;
  return attributesKept ?? [credential(offset, field.length)];
}

function credential(start: number, length: number): Detection {
  return { kind: "credential", start, end: start + length };
}

/** Masks the cookie of a response but not its attributes, unless the header is malformed. */
function maskAroundAttributes(field: string, offset: number) {
  const cookie = /^[\w!#$%&'*+.^|~-]+[ \t]*=[ \t]*(?:"[^"\r\n]*"|[^\s"]*)$/;
  const masks: Detection[] = [];
  let partStart = offset;
  for (const [index, part] of field.split(";").entries()) {
    const trimmed = part.trim();
    const isCookie = index === 0 || (trimmed !== "" && !isAttribute(trimmed));
    if (isCookie) {
      // After a broken quote, a fragment of the value could pass for an attribute.
      if (!cookie.test(trimmed)) return undefined;
      masks.push(credential(partStart + part.indexOf(trimmed), trimmed.length));
    }
    partStart += part.length + 1;
  }
  return masks;
}

function isAttribute(part: string) {
  return (
    /^(?:secure|httponly|partitioned)$/i.test(part) ||
    /^path\s*=\s*\/[\w./%~-]*$/i.test(part) ||
    /^domain\s*=\s*\.?[\w.-]+$/i.test(part) ||
    /^samesite\s*=\s*(?:lax|none|strict)$/i.test(part) ||
    /^priority\s*=\s*(?:low|medium|high)$/i.test(part) ||
    /^max-age\s*=\s*-?\d+$/i.test(part) ||
    /^expires\s*=\s*[a-z]{3}, \d{1,2} [a-z]{3} \d{4} \d\d:\d\d:\d\d GMT$/i.test(part)
  );
}

/** Finds the value of each cookie on its own, so that copies without its name are masked too. */
function cookieValues(field: string, response: boolean, offset: number) {
  const values: Detection[] = [];
  const pairs = /(^|[;,])\s*[\w!#$%&'*+.^|~-]+[ \t]*=[ \t]*(?:"([^"\r\n;]*)"|([^\s,;"']+))/dg;
  for (const pair of field.matchAll(pairs)) {
    const isResponseAttribute = response && pair[1] === ";";
    // A list of cookies can come from a response too.
    if (isResponseAttribute || isAttribute(pair[0].replace(/^[;,]/, "").trim())) continue;

    const indices = requiredCapture(pair.indices);
    const [start, end] = requiredCapture(indices[2] ?? indices[3]);
    // Copies of a flag or placeholder would match unrelated text.
    const isDistinctive = end - start >= 4;
    if (isDistinctive) values.push(credential(offset + start, end - start));
  }
  return values;
}
