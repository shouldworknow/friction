import type { Detection } from "../../core/redaction/engine.ts";
import { projectBlocks } from "./blocks.ts";
import { findCopies, wholeCopy } from "./copies.ts";
import type { DisclosureCheck } from "./disclosure.ts";
import { copyKind, knownSecrets, type KnownSecrets } from "./known-secrets.ts";
import type { OriginalField } from "./record-fields.ts";

// Collect every secret before looking for copies, so the order of Records doesn't matter.
export async function propagate(scopes: OriginalField[][], disclosure?: DisclosureCheck) {
  const known = knownSecrets(scopes.flat());
  disclosure?.collect(known);
  if (!known.size) return;
  for (const fields of scopes) {
    const copies = await copiesIn(fields, known);
    for (const [i, field] of fields.entries()) {
      const matches = copies[i];
      if (!matches) throw new Error("Missing redactions for a text block");
      addCopies(field, matches);
    }
  }
}

async function copiesIn(fields: OriginalField[], known: KnownSecrets) {
  const [first, ...rest] = fields;
  if (first && !rest.length) {
    if (first.scalar) return [wholeCopy(first.text, known)];
    if (isOmitted(first)) return [[]];
  }
  const blocks = fields.map((field) => field.text);
  return projectBlocks(blocks, await findCopies(blocks, known));
}

function isOmitted({ text, detections }: OriginalField) {
  return detections.some(
    ({ kind, start, end }) => kind === "uninspectable" && start === 0 && end === text.length,
  );
}

function addCopies(field: OriginalField, copies: Detection[]) {
  const detected = new Set(field.detections.map(maskKey));
  const added = copies.filter((copy) => !detected.has(maskKey(copy)));
  field.detections = [...field.detections, ...added];
}

function maskKey(detection: Detection) {
  return [detection.start, detection.end, copyKind(detection)].join("/");
}
