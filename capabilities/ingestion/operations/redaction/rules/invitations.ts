import { requiredCapture } from "../../../core/redaction/captures.ts";
import type { Detection } from "../../../core/redaction/engine.ts";

// An invitation may grant access or just identify a team. Require a
// label and a plausible code so ordinary discussion remains readable.
export function* invitationCodes(text: string): Generator<Detection> {
  const pattern =
    /(?<![\w-])(?:invite|invitation|join)[ _-]?code\b["']?(?:\s*([:=])\s*|\s+(?:(?:of|is|was)\s+)?)(["'\x60“‘]?)([a-z0-9][\w.-]{2,}[a-z0-9])/dgi;
  for (const match of text.matchAll(pattern)) {
    const [, separator, quote, value] = match;
    const looksGenerated = /\d|[A-Z][._-][A-Z]/.test(requiredCapture(value));
    if (!quote && separator !== "=" && !looksGenerated) continue;
    const [start, end] = requiredCapture(match.indices?.[3]);
    yield { kind: "invitation-code", start, end };
  }
}

export function* invitationField(text: string, label: string): Generator<Detection> {
  if (!/^(?:invite|invitation|join)[ _-]?code$/i.test(label)) return;
  if (/^[a-z0-9][\w.-]{2,}[a-z0-9]$/i.test(text))
    yield { kind: "invitation-code", start: 0, end: text.length };
}
