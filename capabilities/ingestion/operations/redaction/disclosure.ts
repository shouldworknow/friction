import { Predicate } from "effect";
import type { Detection } from "../../core/redaction/engine.ts";
import { resultBlocks } from "./blocks.ts";
import { findCopies } from "./copies.ts";
import { confirmedAnywhere, type KnownSecrets } from "./known-secrets.ts";

// A possible prior disclosure warrants a warning even when the new preview
// preserves a short substring. Discard this literal index before review.
export class DisclosureCheck {
  readonly #credentials: KnownSecrets = new Map();

  collect(known: KnownSecrets) {
    for (const value of known.keys()) this.#credentials.set(value, confirmedAnywhere);
  }

  async #visible(text: string) {
    const matches = await findCopies([text], this.#credentials);
    return matches.some((span) => span.kind === "credential-copy" && !masked(text, span));
  }

  readonly matches = async (text: string, feedback: boolean) => {
    if (!this.#credentials.size) return false;
    if (await this.#visible(text)) return true;
    if (!feedback) return false;
    // A copy may span adjacent MCP text blocks. Feedback with both
    // a result and an error wraps the result one level deeper.
    const payload: unknown = JSON.parse(text);
    const result =
      Predicate.isObject(payload) && !("content" in payload) && "error" in payload
        ? payload["result"]
        : payload;
    const blocks = resultBlocks(result);
    return blocks.length > 1 && this.#visible(blocks.map((block) => block.text).join("\n"));
  };

  [Symbol.dispose]() {
    this.#credentials.clear();
  }
}

function masked(text: string, span: Detection) {
  const start = text.lastIndexOf("[", span.start);
  if (start < 0) return false;
  return ["[REDACTED]", "[OMITTED]", "[non-text content omitted]"].some(
    (marker) => span.end <= start + marker.length && text.startsWith(marker, start),
  );
}
