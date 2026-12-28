import { redactSpans, type Detection, type Redaction } from "../../core/redaction/engine.ts";
import { detectBlocks, detectContext } from "./context.ts";
import { DisclosureCheck } from "./disclosure.ts";
import { propagate } from "./propagation.ts";
import { extractFields, type Build, type FieldInput, type OriginalField } from "./record-fields.ts";
import { fieldDetections } from "../../core/redaction/rules/labelled-fields.ts";

export const redactionVersion = "24";

export type Detect = (text: string) => Promise<Detection[]>;
type Located<T> = T & { at: string; keyIndex?: number };

/** Masks the fields of a session together, so that a secret in one is masked in all of them. */
export async function redactSession(inputs: readonly FieldInput[], detect: Detect) {
  const scopes: OriginalField[][] = [];
  const builders = inputs.map((input) => ({
    build: extractFields(input, scopes),
    kind: input.kind,
  }));
  for (const fields of scopes) await identify(fields, detect);
  const known = await propagate(scopes);
  return {
    fields: builders.map(({ build, kind }) => renderField(build, kind)),
    disclosure: new DisclosureCheck(known.keys()),
  };
}

async function identify(fields: OriginalField[], detect: Detect) {
  const blocks =
    fields.length > 1
      ? await detectBlocks(
          fields.map((f) => f.text),
          detect,
        )
      : undefined;
  for (const [index, field] of fields.entries()) {
    const { text, context } = field;
    if (field.scalar) {
      field.detections = fieldDetections(text, context);
      continue;
    }
    const providers = await detect(text);
    const spans = blocks?.[index] ?? (await detectContext(text, context, detect));
    field.detections = [...field.detections, ...providers, ...spans];
  }
}

function renderField(build: Build, kind: FieldInput["kind"]) {
  const redactions: Located<Redaction>[] = [];
  const result = build(({ text, detections }, at, keyIndex) => {
    const path = keyIndex === undefined ? { at } : { at, keyIndex };
    const field = redactSpans(text, detections);
    for (const mask of field.redactions) redactions.push({ ...path, ...mask });
    return field.preview;
  }, "");
  return { preview: kind === "text" ? String(result) : JSON.stringify(result), redactions };
}
