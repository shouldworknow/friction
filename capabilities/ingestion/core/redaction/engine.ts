// Offsets are half-open UTF-16 ranges in one original, decoded field.
// Detectors supply locations only. Never copy scanner payloads into metadata.
type Span = { readonly start: number; readonly end: number };
export type Detection = Span & {
  readonly jsonDepth?: number;
  readonly jsonNumber?: true;
} & (
    | { readonly kind: "provider"; readonly confidence: "high" | "medium" | "low" }
    | { readonly kind: keyof typeof decisions }
  );

type Category = "credential" | "email" | "home" | "omission";
type Decision = {
  readonly category: Category;
  readonly reason: string;
  readonly possible?: true;
};
export type Redaction = Span & Decision;
type RedactedText = { readonly preview: string; readonly redactions: readonly Redaction[] };

function provider(confidence: "high" | "medium" | "low"): Decision | undefined {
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
  if (detection.kind === "provider") return provider(detection.confidence);
  if (!Object.hasOwn(decisions, detection.kind)) throw new Error("Unknown detection kind");
  return { ...decisions[detection.kind] };
}

function boundary(text: string, offset: number) {
  if (offset === 0) return true;
  if (!Number.isInteger(offset)) return false;
  const previous = text.codePointAt(offset - 1);
  return previous !== undefined && previous <= 0xffff;
}

type Match = Detection & { readonly decision: Decision };
type Group = { start: number; end: number; matches: Match[] };

// A connected group has one replacement, even if a later match overlaps
// two earlier ones. Adjacent spans still describe independent values.
function plan(text: string, detections: readonly Detection[]) {
  const matches: Match[] = [];
  for (const detection of detections) {
    const { start, end } = detection;
    if (!boundary(text, start) || !boundary(text, end) || start >= end)
      throw new RangeError("Invalid detection range");
    const decision = classify(detection);
    if (decision) matches.push({ ...detection, decision });
  }
  matches.sort(
    (a, b) =>
      a.start - b.start || a.end - b.end || a.decision.reason.localeCompare(b.decision.reason),
  );
  const groups: Group[] = [];
  for (const match of matches) {
    const group = groups.at(-1);
    if (group && match.start < group.end) {
      group.end = Math.max(group.end, match.end);
      group.matches.push(match);
    } else {
      groups.push({ start: match.start, end: match.end, matches: [match] });
    }
  }
  return groups;
}

const marker = "[REDACTED]";

// A bare JSON number needs a quoted marker at the same encoding depth.
function replacement(matches: readonly Match[]) {
  if (matches.some((m) => m.decision.category === "omission")) return "[OMITTED]";
  const numeric = matches.find((m) => m.jsonNumber);
  if (!numeric) return marker;
  let quoted = JSON.stringify(marker);
  for (let i = 0; i < (numeric.jsonDepth ?? 0); i++) quoted = JSON.stringify(quoted).slice(1, -1);
  return quoted;
}

export function redactSpans(text: string, detections: readonly Detection[]): RedactedText {
  const redactions: Redaction[] = [];
  const preview: string[] = [];
  let cursor = 0;
  for (const { start, end, matches } of plan(text, detections)) {
    preview.push(text.slice(cursor, start), replacement(matches));
    cursor = end;
    // Keep distinct reasons for the mask. A stronger detection supersedes suspicion.
    const certain = matches.filter((m) => !m.decision.possible);
    const reasons = new Set<string>();
    for (const { decision } of certain.length ? certain : matches) {
      if (reasons.has(decision.reason)) continue;
      reasons.add(decision.reason);
      redactions.push({ start, end, ...decision });
    }
  }
  preview.push(text.slice(cursor));
  return { preview: preview.join(""), redactions };
}
