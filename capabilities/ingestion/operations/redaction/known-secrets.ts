import { classify, type Detection } from "../../core/redaction/engine.ts";
import { decodeNested } from "./json-strings.ts";
import type { InspectedField } from "./record-fields.ts";
import { signatureCopies } from "../../core/redaction/rules/links.ts";
import { passcodeCopies } from "../../core/redaction/rules/passcodes.ts";

type CopyKind = "credential-copy" | "possible-copy";
type Secret = { kind: CopyKind; matches: "anywhere" | "whole-word" | "whole-field" };
export type KnownSecrets = Map<string, Secret>;

export const confirmedAnywhere: Secret = { kind: "credential-copy", matches: "anywhere" };

export function knownSecrets(fields: InspectedField[]) {
  const known: KnownSecrets = new Map();
  for (const field of fields) {
    for (const { value, secret } of secretsIn(field)) {
      if (value && outranks(secret, known.get(value))) known.set(value, secret);
    }
  }
  return known;
}

export function copyKind(detection: Detection): CopyKind | undefined {
  const decision = classify(detection);
  if (decision?.category !== "credential") return undefined;
  return decision.possible ? "possible-copy" : "credential-copy";
}

function* secretsIn({ original, detections }: InspectedField) {
  // An enclosing credential also confirms any suspected values inside it.
  let confirmedUntil = 0;
  for (const detection of detections.toSorted(enclosingFirst)) {
    const { start, end, jsonDepth } = detection;
    const ownKind = copyKind(detection);
    if (!ownKind) continue;
    if (ownKind === "credential-copy") confirmedUntil = Math.max(confirmedUntil, end);

    const kind = end <= confirmedUntil ? "credential-copy" : ownKind;
    const value = decodeNested(original.text.slice(start, end), jsonDepth);
    if (detection.kind === "passcode") yield* anywhere(passcodeCopies(value));
    else if (detection.kind === "url-signature") yield* anywhere(signatureCopies(value));
    else yield { value, secret: { kind, matches: matchesFor(value) } };
  }
}

function anywhere(values: string[]) {
  return values.map((value) => ({ value, secret: confirmedAnywhere }));
}

function enclosingFirst(a: Detection, b: Detection) {
  return a.start - b.start || b.end - a.end;
}

// Short values would otherwise mask unrelated text.
function matchesFor(value: string): Secret["matches"] {
  const hasFourCharacters = /^.{4}/su.test(value);
  if (hasFourCharacters) return "anywhere";
  const isPunctuation = /^[\p{P}\s$+<=>^`|~]+$/u.test(value);
  return isPunctuation ? "whole-field" : "whole-word";
}

function outranks(secret: Secret, existing: Secret | undefined) {
  if (existing?.kind !== "credential-copy") return true;
  return secret.kind === "credential-copy" && secret.matches === "anywhere";
}
