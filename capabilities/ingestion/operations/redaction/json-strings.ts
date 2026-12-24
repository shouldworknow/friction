import type { Detection } from "../../core/redaction/engine.ts";

export function encodedSpans(json: string, contentStart: number, spans: Detection[]): Detection[] {
  const encodedPosition = encodedPositions(
    json,
    contentStart,
    spans.flatMap((span) => [span.start, span.end]),
  );
  return spans.map((span) => ({
    ...span,
    jsonDepth: (span.jsonDepth ?? 0) + 1,
    start: encodedPosition(span.start),
    end: encodedPosition(span.end),
  }));
}

function encodedPositions(json: string, contentStart: number, positions: number[]) {
  const encoded = new Map<number, number>();
  let at = contentStart;
  let decoded = 0;
  for (const position of positions.toSorted((a, b) => a - b)) {
    for (; decoded < position; decoded++) at += characterLength(json, at);
    encoded.set(position, at);
  }
  return (position: number) => {
    const found = encoded.get(position);
    if (found === undefined) throw new Error("Missing encoded redaction offset");
    return found;
  };
}

function characterLength(json: string, at: number) {
  if (json[at] !== "\\") return 1;
  return json[at + 1] === "u" ? 6 : 2;
}

export function decodeNested(encoded: string, depth = 0) {
  let value = encoded;
  for (let i = 0; i < depth; i++) value = decodeContent(value);
  return value;
}

function decodeContent(content: string) {
  try {
    const value: unknown = JSON.parse('"' + content + '"');
    if (typeof value === "string") return value;
  } catch {
    // Don't let the parser's message quote the credential.
  }
  throw new Error("Cannot decode credential location");
}
