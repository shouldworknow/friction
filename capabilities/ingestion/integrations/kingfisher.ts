import type { DetectionScanner, Finding } from "kingfisher-secret-scanner";
import type { Detection } from "../core/redaction/engine.ts";

// Native ranges are byte offsets, can overlap and need not be returned in
// order. Decode each interval once, preserving BOMs and rejecting split code points.
function providerDetections(bytes: Buffer, findings: readonly Finding[]): Detection[] {
  const visible = findings.filter((f) => f.visible);
  const offsets = new Set(
    visible.flatMap(({ location }) => [location.startOffset, location.endOffset]),
  );
  const positions = new Map<number, number>();
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  let cursor = 0;
  let position = 0;
  for (const end of [...offsets].toSorted((a, b) => a - b)) {
    if (!Number.isSafeInteger(end) || end < 0 || end > bytes.length)
      throw new Error("Invalid scanner offset");
    position += decoder.decode(bytes.subarray(cursor, end)).length;
    positions.set(end, position);
    cursor = end;
  }
  return visible.map(({ location, confidence }) => {
    const start = positions.get(location.startOffset);
    const end = positions.get(location.endOffset);
    if (start === undefined || end === undefined || start >= end)
      throw new Error("Invalid scanner range");
    return { kind: "provider", start, end, confidence };
  });
}

// Some rules require whitespace after the credential. Keep the original
// scan and retry with equal-width spaces at prose boundaries. Only accept
// unchanged spans immediately followed by a substituted character.
async function detect(scanner: DetectionScanner, text: string) {
  async function scan(input: string) {
    const bytes = Buffer.from(input);
    return providerDetections(bytes, await scanner.scan(bytes));
  }
  const detections = await scan(text);
  const prose = text.replace(/(?<=[\w-])(?:[,\]]|[.!?;:](?![\w-]))/g, " ");
  if (prose !== text) {
    for (const match of await scan(prose)) {
      const { start, end } = match;
      if (text[end] !== prose[end] && text.slice(start, end) === prose.slice(start, end))
        detections.push(match);
    }
  }
  return detections;
}

// Reuse a single detector for a batch. No provider validation, file scanning,
// or SDK finding objects cross this boundary.
export async function openKingfisher({ maxInputBytes = 64 * 1024 * 1024 } = {}) {
  let scanner: DetectionScanner;
  let version: string;
  try {
    // Defer loading the native module until the first scan. Other runtime
    // operations remain available if the scanner cannot be installed.
    const sdk = await import("kingfisher-secret-scanner");
    version = sdk.version;
    scanner = await sdk.DetectionScanner.create({
      redact: true,
      dedup: false,
      maxInputBytes,
      // Imported text must never control which detections are reported.
      policy: { inlineIgnores: false },
    });
  } catch {
    throw new Error("Cannot initialize the Kingfisher credential scanner");
  }
  async function scan(text: string): Promise<Detection[]> {
    if (Buffer.byteLength(text) > maxInputBytes) {
      return [{ kind: "uninspectable", start: 0, end: text.length }];
    }
    try {
      return await detect(scanner, text);
    } catch {
      // Native exceptions can include source data. A failure is never a clean scan.
      throw new Error("Credential scan failed");
    }
  }
  return {
    version,
    detect: scan,
    async [Symbol.asyncDispose]() {
      try {
        await scanner.close();
      } catch {
        throw new Error("Cannot close the Kingfisher credential scanner");
      }
    },
  };
}
