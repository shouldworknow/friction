import type { Detection } from "../../core/redaction/engine.ts";
import { projectBlocks } from "./blocks.ts";
import { findCopies, wholeCopy } from "./copies.ts";
import { copyKind, knownSecrets, type KnownSecrets } from "./known-secrets.ts";
import type { InspectedField, OriginalField } from "./record-fields.ts";

/** Adds copies of every secret to what was detected in each field. */
export async function propagate(scopes: InspectedField[][]) {
  // Collect every secret before looking for copies, so the order of Records doesn't matter.
  const known = knownSecrets(scopes.flat());
  const detections = new Map<OriginalField, Detection[]>();
  for (const fields of scopes) {
    const copies = await copiesIn(fields, known);
    for (const [i, field] of fields.entries()) {
      const matches = copies[i];
      if (!matches) throw new Error("Missing redactions for a text block");
      detections.set(field.original, withCopies(field.detections, matches));
    }
  }
  return { known, detections };
}

async function copiesIn(fields: InspectedField[], known: KnownSecrets) {
  if (!known.size) return fields.map(() => []);
  const [first, ...rest] = fields;
  if (first && !rest.length) {
    if (first.original.scalar) return [wholeCopy(first.original.text, known)];
    if (isOmitted(first)) return [[]];
  }
  const blocks = fields.map((field) => field.original.text);
  return projectBlocks(blocks, await findCopies(blocks, known));
}

function isOmitted({ original, detections }: InspectedField) {
  const { length } = original.text;
  return detections.some(
    ({ kind, start, end }) => kind === "uninspectable" && start === 0 && end === length,
  );
}

function withCopies(detections: Detection[], copies: Detection[]) {
  const detected = new Set(detections.map(maskKey));
  return [...detections, ...copies.filter((copy) => !detected.has(maskKey(copy)))];
}

function maskKey(detection: Detection) {
  return [detection.start, detection.end, copyKind(detection)].join("/");
}
