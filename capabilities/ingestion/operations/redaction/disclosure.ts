import { markers } from "../../core/content.ts";
import type { Detection } from "../../core/redaction/engine.ts";
import { findCopies } from "./copies.ts";
import { confirmedAnywhere, type KnownSecrets } from "./known-secrets.ts";

// A possible prior disclosure warrants a warning even when the new preview
// preserves a short substring. Discard this literal index before review.
export class DisclosureCheck {
  readonly #credentials: KnownSecrets;

  constructor(credentials: Iterable<string>) {
    this.#credentials = new Map(Array.from(credentials, (value) => [value, confirmedAnywhere]));
  }

  readonly matches = async (text: string) => {
    if (!this.#credentials.size) return false;
    const matches = await findCopies([text], this.#credentials);
    return matches.some((span) => span.kind === "credential-copy" && !masked(text, span));
  };

  [Symbol.dispose]() {
    this.#credentials.clear();
  }
}

function masked(text: string, span: Detection) {
  const start = text.lastIndexOf("[", span.start);
  if (start < 0) return false;
  return markers.some(
    (marker) => span.end <= start + marker.length && text.startsWith(marker, start),
  );
}
