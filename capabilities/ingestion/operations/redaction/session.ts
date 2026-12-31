import { redactSpans, type Detection, type Redaction } from "../../core/redaction/engine.ts";
import { inspectScope } from "./context.ts";
import { DisclosureCheck } from "./disclosure.ts";
import { propagate } from "./propagation.ts";
import {
  extractFields,
  type Build,
  type FieldInput,
  type InspectedField,
  type OriginalField,
} from "./record-fields.ts";

export const redactionVersion = "25";

export type Detect = (text: string) => Promise<Detection[]>;
type Located<T> = T & { at: string; keyIndex?: number };

/** Masks the fields of a session together, so that a secret in one is masked in all of them. */
export async function redactSession(inputs: readonly FieldInput[], detect: Detect) {
  const scopes: OriginalField[][] = [];
  const builders = inputs.map((input) => ({
    build: extractFields(input, scopes),
    kind: input.kind,
  }));
  const inspected: InspectedField[][] = [];
  const detectOnce = remembering(detect);
  for (const fields of scopes) inspected.push(await inspectScope(fields, detectOnce));
  const { known, detections } = await propagate(inspected);
  return {
    fields: builders.map(({ build, kind }) => renderField(build, kind, detections)),
    disclosure: new DisclosureCheck(known.keys()),
  };
}

/**
 * Most texts of a session are short names and values that repeat, and each scan has a fixed cost.
 * Don't share this between sessions, because it holds their credentials.
 */
function remembering(detect: Detect): Detect {
  const scans = new Map<string, ReturnType<Detect>>();
  return (text) => {
    const scan = scans.get(text) ?? detect(text);
    scans.set(text, scan);
    return scan;
  };
}

function renderField(
  build: Build,
  kind: FieldInput["kind"],
  detections: ReadonlyMap<OriginalField, Detection[]>,
) {
  const redactions: Located<Redaction>[] = [];
  const result = build((original, at, keyIndex) => {
    const detected = detections.get(original);
    if (!detected) throw new Error("A field wasn't inspected for credentials");
    const path = keyIndex === undefined ? { at } : { at, keyIndex };
    const field = redactSpans(original.text, detected);
    for (const mask of field.redactions) redactions.push({ ...path, ...mask });
    return field.preview;
  }, "");
  return { preview: kind === "text" ? String(result) : JSON.stringify(result), redactions };
}
