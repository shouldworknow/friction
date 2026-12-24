import { requiredCapture } from "../../../core/redaction/captures.ts";
import type { Detection } from "../../../core/redaction/engine.ts";
import { captures, matchAt } from "../spans.ts";

export function* linkLogins(text: string) {
  yield* captures(text, /:\/\/([^/\s@]+)@/dg, "credential");
  yield* captures(text, /:\/\/[^/:\s@]*:([^/\s@]+)@/dg, "credential");
}

// Signature labels also occur in public metadata. Decode only the parameter
// name here and keep the original value offsets, including encoded padding.
export function* linkSignatures(text: string): Generator<Detection> {
  const names = /(?:\?|&(?:amp;)?)([\w%.-]+)=(?:[ \t]*\r?\n[ \t]*)?/gi;
  const signature = /(?!\[(?:REDACTED|OMITTED)\])[^\s?&#"'<>\x60\])}\\|“”‘’]+/y;
  for (const match of text.matchAll(names)) {
    const name = decodeUrlPart(requiredCapture(match[1]));
    if (!/^(?:sig|signature|x-(?:amz|goog)-signature)$/i.test(name)) continue;
    const start = match.index + match[0].length;
    const value = matchAt(signature, text, start)?.[0];
    if (!value) continue;
    const end = signatureEnd(text, start, start + value.length, match[0].includes("\n"));
    if (end > start) yield { kind: "url-signature", start, end };
  }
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

// A client can echo the original query value or the decoded signature,
// sometimes without its trailing base64 padding.
export function signatureCopies(value: string) {
  return [value, decodeUrlPart(value)].flatMap((copy) => {
    const unpadded = copy.replace(/(?:%3d|=){1,2}$/i, "");
    const isPlaceholder = unpadded.trim().length < 4;
    return isPlaceholder ? [] : [copy, unpadded];
  });
}

function decodeUrlPart(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    // Malformed percent escapes still need literal matching.
    return value;
  }
}
