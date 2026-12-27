import type { Detection } from "../engine.ts";
import { containingDocument, type DocumentRange } from "../document-ranges.ts";
import { captures } from "../spans.ts";

export function* privateKeys(text: string, documents: DocumentRange[]): Generator<Detection> {
  const key =
    /(-----BEGIN [\w ]*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [\w ]*PRIVATE KEY(?: BLOCK)?-----|$))/dg;
  const documentAt = containingDocument(documents);
  for (const span of captures(text, key, "credential")) {
    // Decoded strings own markers inside their documents. Carry an open key
    // into later blocks without slicing through a JSON string or escape.
    const start = documentAt(span.start)?.end ?? span.start;
    const end = documentAt(span.end - 1)?.end ?? span.end;
    if (start < end) yield { ...span, start, end };
  }
}
