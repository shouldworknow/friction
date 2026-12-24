import { requiredCapture } from "./captures.ts";
import type { Detection } from "./engine.ts";

// Only a response header has attributes. Even a cookie named Path or
// Secure in a request can carry a credential.
function attribute(part: string) {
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

// An echo may contain just the value. Don't propagate tiny fragments from
// flags or placeholders through unrelated text and JSON field names.
function values(value: string, response: boolean, offset: number) {
  const found: Detection[] = [];
  const pairs = /(^|[;,])\s*[\w!#$%&'*+.^|~-]+[ \t]*=[ \t]*(?:"([^"\r\n;]*)"|([^\s,;"']+))/dg;
  for (const pair of value.matchAll(pairs)) {
    if (response && pair[1] === ";") continue;
    const indices = requiredCapture(pair.indices);
    const [start, end] = requiredCapture(indices[2] ?? indices[3]);
    if (end - start >= 4)
      found.push({ kind: "credential", start: offset + start, end: offset + end });
  }
  return found;
}

function responseMasks(value: string, offset: number) {
  const parts = value.split(";");
  const pair = /^[\w!#$%&'*+.^|~-]+[ \t]*=[ \t]*(?:"[^"\r\n]*"|[^\s"]*)$/;
  const found: Detection[] = [];
  let start = offset;
  for (const [i, part] of parts.entries()) {
    const trimmed = part.trim();
    if (i === 0 || (trimmed && !attribute(trimmed))) {
      // Never interpret fragments of a broken quoted cookie as attributes.
      if (!pair.test(trimmed)) return undefined;
      const at = start + part.indexOf(trimmed);
      found.push({ kind: "credential", start: at, end: at + trimmed.length });
    }
    start += part.length + 1;
  }
  return found;
}

export function cookieField(value: string, response: boolean, offset = 0): Detection[] {
  const whole: Detection = { kind: "credential", start: offset, end: offset + value.length };
  const masks = response ? responseMasks(value, offset) : undefined;
  return [...(masks ?? [whole]), ...values(value, response, offset)];
}

export function cookieHeader(text: string, offset: number, response: boolean) {
  const body = /[^\r\n]+(?:\r?\n[ \t]+[\w-]+=[^\r\n]*)*/y;
  body.lastIndex = offset;
  const header = body.exec(text);
  return header ? cookieField(header[0], response, offset) : [];
}
