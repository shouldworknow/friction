import type { DetectionScanner, Finding } from "kingfisher-secret-scanner";
import type { Detection } from "../core/redaction/engine.ts";

/** The scanner can't be used. Its own errors can quote the text, so none is kept. */
export class ScannerError extends Error {}

export async function openKingfisher({ maxInputBytes = 64 * 1024 * 1024 } = {}) {
  const { scanner, version } = await loadScanner(maxInputBytes);

  async function detect(text: string): Promise<Detection[]> {
    if (Buffer.byteLength(text) > maxInputBytes)
      return [{ kind: "uninspectable", start: 0, end: text.length }];
    try {
      const detections = await scan(scanner, text);
      for (const pattern of surroundings)
        detections.push(...(await scanWithout(pattern, scanner, text)));
      return detections;
    } catch {
      throw new ScannerError("Credential scan failed");
    }
  }

  async function close() {
    try {
      await scanner.close();
    } catch {
      throw new Error("Cannot close the Kingfisher credential scanner");
    }
  }

  return { version, detect, [Symbol.asyncDispose]: close };
}

async function loadScanner(maxInputBytes: number) {
  try {
    // Loading it here keeps the rest of Friction working where the native module can't be installed.
    const { DetectionScanner, version } = await import("kingfisher-secret-scanner");
    const scanner = await DetectionScanner.create({
      redact: true,
      dedup: false,
      maxInputBytes,
      // Otherwise a comment in the scanned text could hide a credential.
      policy: { inlineIgnores: false },
    });
    return { scanner, version };
  } catch {
    throw new ScannerError("Cannot initialize the Kingfisher credential scanner");
  }
}

async function scan(scanner: DetectionScanner, text: string) {
  const bytes = Buffer.from(text);
  return toDetections(bytes, await scanner.scan(bytes));
}

const codes = /[^ -~]\[[\d;]*[mK]|\\[nrt]|%[\dA-F]{2}/; // Colors, escaped lines and encoded characters
const markup = /(?<=[\w-])(?:[*<>|}&/#%(~$+\\]|[^ -~\t\r\n])/; // Also links and other scripts

// Most rules only match a credential before whitespace or a quote, and after a character that can't
// belong to it. A credential can contain some of what surrounds others, such as a slash, so a scan
// for one group leaves the other in place.
const surroundings = [
  /(?<=[\w-])(?:[,\]]|[.!?;:](?![\w-]))/g, // Punctuation
  new RegExp(`${codes.source}|${markup.source}`, "gi"),
];

// Scan again with spaces in place of what surrounds a credential. Keep only what they revealed.
async function scanWithout(pattern: RegExp, scanner: DetectionScanner, text: string) {
  const spaced = text.replace(pattern, (found) => " ".repeat(found.length));
  if (spaced === text) return [];

  const detections = await scan(scanner, spaced);
  return detections.filter(({ start, end }) => {
    const isRevealed = [start - 1, end].some((at) => text[at] !== spaced[at]);
    return isRevealed && text.slice(start, end) === spaced.slice(start, end);
  });
}

function toDetections(bytes: Buffer, findings: readonly Finding[]): Detection[] {
  const visible = findings.filter((finding) => finding.visible);
  const offsets = visible.flatMap(({ location }) => [location.startOffset, location.endOffset]);
  const positions = textPositions(bytes, offsets);

  return visible.map(({ location, confidence }) => {
    const start = positions.get(location.startOffset);
    const end = positions.get(location.endOffset);
    if (start === undefined || end === undefined || start >= end)
      throw new Error("Invalid scanner range");
    return { kind: "provider", start, end, confidence };
  });
}

/** Finds where each byte offset falls in the decoded text, reading the bytes only once. */
function textPositions(bytes: Buffer, offsets: number[]) {
  const positions = new Map<number, number>();
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  let decodedBytes = 0;
  let position = 0;
  for (const offset of [...new Set(offsets)].toSorted((a, b) => a - b)) {
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > bytes.length)
      throw new Error("Invalid scanner offset");
    position += decoder.decode(bytes.subarray(decodedBytes, offset)).length;
    positions.set(offset, position);
    decodedBytes = offset;
  }
  return positions;
}
