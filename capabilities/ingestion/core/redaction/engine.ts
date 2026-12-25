import type { RedactionCategory } from "@friction/sources/core";
import { redacted, uninspected } from "../content.ts";

/** A range of UTF-16 code units in a field, from `start` up to but not including `end`. */
type Span = { readonly start: number; readonly end: number };
type Confidence = "high" | "medium" | "low";
export type Detection = Span & {
  readonly jsonDepth?: number;
  readonly jsonNumber?: true;
} & (
    | { readonly kind: "provider"; readonly confidence: Confidence }
    | { readonly kind: keyof typeof decisions }
  );

type Decision = {
  readonly category: RedactionCategory;
  readonly reason: string;
  readonly possible?: true;
};
export type Redaction = Span & Decision;
type RedactedText = { readonly preview: string; readonly redactions: readonly Redaction[] };

const decisions = {
  "possible-copy": {
    category: "credential",
    possible: true,
    reason: "Copy of a possible credential in this session",
  },
  "url-signature": { category: "credential", reason: "Signed URL signature" },
  "credential-copy": { category: "credential", reason: "Copy of a credential in this session" },
  passcode: { category: "credential", reason: "One-time passcode" },
  credential: { category: "credential", reason: "Credential in context" },
  "invitation-code": { category: "credential", possible: true, reason: "Possible invitation code" },
  "possible-credential": {
    category: "credential",
    possible: true,
    reason: "Possible credential in context",
  },
  home: { category: "home", reason: "Home directory path" },
  email: { category: "email", reason: "Email address" },
  uninspectable: { category: "omission", reason: "Incomplete inspection" },
} satisfies Record<string, Decision>;

export function classify(detection: Detection): Decision | undefined {
  if (detection.kind === "provider") return classifyProvider(detection.confidence);
  if (!Object.hasOwn(decisions, detection.kind)) throw new Error("Unknown detection kind");
  return { ...decisions[detection.kind] };
}

function classifyProvider(confidence: Confidence): Decision | undefined {
  switch (confidence) {
    case "high":
      return { category: "credential", reason: "Recognized provider credential" };
    case "medium":
      return { category: "credential", possible: true, reason: "Possible provider credential" };
    case "low":
      return undefined;
  }
  throw new Error("Unknown provider confidence");
}

export function redactSpans(text: string, detections: readonly Detection[]): RedactedText {
  const redactions: Redaction[] = [];
  const preview: string[] = [];
  let maskedUpTo = 0;
  for (const mask of planMasks(classifyAll(text, detections))) {
    preview.push(text.slice(maskedUpTo, mask.start), replacement(mask.matches));
    redactions.push(...explain(mask));
    maskedUpTo = mask.end;
  }
  preview.push(text.slice(maskedUpTo));
  return { preview: preview.join(""), redactions };
}

type Match = Detection & { readonly decision: Decision };
type Mask = { start: number; end: number; matches: Match[] };

function classifyAll(text: string, detections: readonly Detection[]) {
  return detections.flatMap((detection): Match[] => {
    const { start, end } = detection;
    if (start >= end || !isBoundary(text, start) || !isBoundary(text, end))
      throw new RangeError("Invalid detection range");
    const decision = classify(detection);
    return decision ? [{ ...detection, decision }] : [];
  });
}

function isBoundary(text: string, offset: number) {
  if (offset === 0) return true;
  if (!Number.isInteger(offset)) return false;
  const previous = text.codePointAt(offset - 1);
  const splitsSurrogatePair = previous !== undefined && previous > 0xffff;
  return previous !== undefined && !splitsSurrogatePair;
}

/** Joins matches that overlap under one mask. Matches that only touch are separate values. */
function planMasks(matches: readonly Match[]) {
  const masks: Mask[] = [];
  for (const match of matches.toSorted(byPosition)) {
    const mask = masks.at(-1);
    if (mask && match.start < mask.end) {
      mask.end = Math.max(mask.end, match.end);
      mask.matches.push(match);
    } else {
      masks.push({ start: match.start, end: match.end, matches: [match] });
    }
  }
  return masks;
}

function byPosition(a: Match, b: Match) {
  return a.start - b.start || a.end - b.end || a.decision.reason.localeCompare(b.decision.reason);
}

function replacement(matches: readonly Match[]) {
  if (matches.some(({ decision }) => decision.category === "omission")) return uninspected;
  const number = matches.find((match) => match.jsonNumber);
  return number ? quoteInJson(redacted, number.jsonDepth ?? 0) : redacted;
}

/** Quotes text that replaces a bare JSON number, escaped for JSON encoded `depth` times over. */
function quoteInJson(text: string, depth: number) {
  let quoted = JSON.stringify(text);
  for (let level = 0; level < depth; level++) quoted = JSON.stringify(quoted).slice(1, -1);
  return quoted;
}

/** Gives each distinct reason for a mask. Suspicions don't count once something is certain. */
function explain({ start, end, matches }: Mask): Redaction[] {
  const certain = matches.filter(({ decision }) => !decision.possible);
  const reasons = new Map<string, Decision>();
  for (const { decision } of certain.length ? certain : matches)
    reasons.set(decision.reason, decision);
  return [...reasons.values()].map((decision) => ({ start, end, ...decision }));
}
