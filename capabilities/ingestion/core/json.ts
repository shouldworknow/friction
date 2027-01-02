// Node supports lossless JSON parsing beyond the project's ES2024 library declarations.
declare const JSON: typeof globalThis.JSON & {
  rawJSON(source: string): { readonly rawJSON: string };
  isRawJSON(value: unknown): boolean;
};

export function parseLosslessJson(text: string): unknown {
  return JSON.parse(text, (_key: string, value: unknown, context?: { source: string }) => {
    if (typeof value !== "number" || !context) return value;
    const unsafe = Number.isInteger(value) && !Number.isSafeInteger(value);
    return unsafe || String(value) !== context.source ? JSON.rawJSON(context.source) : value;
  });
}

/** Whether a value is an object rather than a list, null or a number that kept its source. */
export function isJsonObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  return !Array.isArray(value) && !JSON.isRawJSON(value);
}

// Scan each candidate once. Ignore delimiters inside JSON strings.
export function documentEnd(text: string, start: number) {
  const opening = text[start];
  const closing = opening === "[" ? "]" : "}";
  let depth = 1;
  let quoted = false;
  for (let index = start + 1; index < text.length; index++) {
    const char = text[index];
    if (quoted && char === "\\") index++;
    else if (char === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (char === opening) depth++;
    else if (char === closing && --depth === 0) return index + 1;
  }
  return text.length;
}
