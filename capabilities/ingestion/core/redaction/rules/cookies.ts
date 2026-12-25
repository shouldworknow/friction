import { requiredCapture } from "../captures.ts";
import type { Detection } from "../engine.ts";

export function cookieHeader(text: string, offset: number, response: boolean) {
  const body = /[^\r\n]+(?:\r?\n[ \t]+[\w-]+=[^\r\n]*)*/y;
  body.lastIndex = offset;
  const header = body.exec(text);
  return header ? cookieField(header[0], response, offset) : [];
}

export function cookieField(field: string, response: boolean, offset = 0): Detection[] {
  const attributesKept = response ? maskAroundAttributes(field, offset) : undefined;
  const masks = attributesKept ?? [credential(offset, field.length)];
  return [...masks, ...cookieValues(field, response, offset)];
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
