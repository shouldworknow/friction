import { redactSpans, type Detection } from "../../core/redaction/engine.ts";
import { detectBlocks, detectContext } from "./context.ts";
import type { DisclosureCheck } from "./disclosure.ts";
import { propagate } from "./propagation.ts";
import { extractFields, type Build, type Input, type OriginalField } from "./record-fields.ts";
import { fieldDetections } from "./rules/fields.ts";

export const redactionVersion = "15";

export type Detect = (text: string) => Promise<Detection[]>;
type Redaction = ReturnType<typeof redactSpans>["redactions"][number];
type Located<T> = T & { at: string; keyIndex?: number };

export async function redactSession(
  inputs: readonly Input[],
  detect: Detect,
  { disclosure }: { disclosure?: DisclosureCheck | undefined } = {},
) {
  const scopes: OriginalField[][] = [];
  const builders = inputs.map((input) => ({
    build: extractFields(input, scopes),
    kind: input.kind,
  }));
  for (const fields of scopes) await identify(fields, detect);
  await propagate(scopes, disclosure);
  return { records: builders.map(({ build, kind }) => renderRecord(build, kind)) };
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
    field.detections = [...providers, ...spans];
  }
}

function renderRecord(build: Build, kind: Input["kind"]) {
  const redactions: Located<Redaction>[] = [];
  const result = build(({ text, detections }, at, keyIndex) => {
    const path = keyIndex === undefined ? { at } : { at, keyIndex };
    const field = redactSpans(text, detections);
    for (const mask of field.redactions) redactions.push({ ...path, ...mask });
    return field.preview;
  }, "");
  return { preview: kind === "text" ? String(result) : JSON.stringify(result), redactions };
}
