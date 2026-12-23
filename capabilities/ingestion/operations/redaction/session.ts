import { Predicate } from "effect";
import { rootField, type FieldContext } from "../../core/redaction/fields.ts";
import { detectContext, memberField, numericContext, resultContext } from "./context.ts";
import { cleanText } from "../../core/content.ts";
import { parseLosslessJson } from "../../core/json.ts";
import { redactSpans, type Detection } from "../../core/redaction/engine.ts";
import { propagate, type DisclosureCheck, type OriginalField } from "./propagation.ts";

export const redactionVersion = "13";

type Input = { kind: "text" | "data" | "result"; input: string };
export type Detect = (text: string) => Promise<Detection[]>;
type Field = ReturnType<typeof redactSpans>;
type Located<T> = T & { at: string; keyIndex?: number };
type Render = (field: OriginalField, at: string, keyIndex?: number) => string;
type Build = (render: Render, at: string) => unknown;
declare const JSON: typeof globalThis.JSON & { isRawJSON(value: unknown): boolean };

function parse(input: string): unknown {
  try {
    return parseLosslessJson(input);
  } catch {
    throw new Error("Invalid structured Record");
  }
}

function scalar(value: unknown, fieldContext: FieldContext, scopes: OriginalField[][]): Build {
  if (value === null || typeof value === "boolean") return () => value;
  const text = JSON.stringify(value);
  const field: OriginalField = {
    text,
    scalar: true,
    detections: numericContext(text, fieldContext),
  };
  scopes.push([field]);
  return (render, at) => {
    const preview = render(field, at);
    return preview === text ? value : preview;
  };
}

// Collect original fields before rendering anything. The temporary builders
// retain structure and block identity only until this session is assembled.
async function prepare(input: Input, detect: Detect, scopes: OriginalField[][]) {
  const root = input.kind === "text" ? input.input : parse(input.input);
  const blocks = input.kind === "result" ? await resultContext(root, detect) : undefined;

  const blockFields: OriginalField[] = [];
  if (blocks?.size) scopes.push(blockFields);

  async function leaf(text: string, fieldContext: FieldContext, context?: Detection[]) {
    const providers = await detect(text);
    const detections = [
      ...providers,
      ...(context ?? (await detectContext(text, fieldContext, detect))),
    ];
    const field = { text, detections };
    if (context) blockFields.push(field);
    else scopes.push([field]);
    return (render: Render, at: string) => render(field, at);
  }
  async function visit(
    value: unknown,
    fieldContext = rootField,
    context?: Detection[],
  ): Promise<Build> {
    if (typeof value === "string") return leaf(value, fieldContext, context);
    if (Array.isArray(value)) {
      const items: Build[] = [];
      for (const item of value) items.push(await visit(item, fieldContext));
      return (render, at) => items.map((build, i) => build(render, at + "/" + i));
    }
    if (!Predicate.isObject(value) || JSON.isRawJSON(value)) {
      return scalar(value, fieldContext, scopes);
    }
    return visitObject(value, fieldContext);
  }
  async function visitObject(value: Record<string, unknown>, fieldContext: FieldContext) {
    const members: Member[] = [];
    for (const [name, item] of Object.entries(value)) {
      // Even an omitted key can identify a credential copied elsewhere in the session.
      const cleaned = cleanText(name);
      if (cleaned !== name) await leaf(name, rootField);
      const key = await leaf(cleaned, rootField);
      const spans = name === "text" ? blocks?.get(value) : undefined;
      members.push({
        key,
        build: await visit(item, memberField(value, name, fieldContext), spans),
      });
    }
    return objectBuilder(members);
  }
  return visit(root);
}

type Member = {
  key: (render: Render, at: string) => string;
  build: Build;
};
function unique(fields: Map<string, unknown>, name: string) {
  let key = name;
  for (let n = 2; fields.has(key); n++) key = name + " " + n;
  return key;
}

function objectBuilder(members: Member[]): Build {
  return (render, at) => {
    const preview = new Map<string, unknown>();
    for (const [index, member] of members.entries()) {
      const key = member.key((field, path) => render(field, path, index), at);
      const name = unique(preview, key);
      const child = member.build(
        render,
        at + "/" + name.replaceAll("~", "~0").replaceAll("/", "~1"),
      );
      preview.set(name, child);
    }
    return Object.fromEntries(preview);
  };
}

function renderRecord(build: Build, kind: Input["kind"]) {
  const redactions: Located<Field["redactions"][number]>[] = [];
  const result = build(({ text, detections }, at, keyIndex) => {
    const path = keyIndex === undefined ? { at } : { at, keyIndex };
    const field = redactSpans(text, detections);
    for (const mask of field.redactions) redactions.push({ ...path, ...mask });
    return field.preview;
  }, "");
  return { preview: kind === "text" ? String(result) : JSON.stringify(result), redactions };
}

export async function redactSession(
  inputs: readonly Input[],
  detect: Detect,
  { disclosure }: { disclosure?: DisclosureCheck | undefined } = {},
) {
  const scopes: OriginalField[][] = [];
  const builders: Build[] = [];
  for (const input of inputs) builders.push(await prepare(input, detect, scopes));
  await propagate(scopes, disclosure);
  return { records: builders.map((build, i) => renderRecord(build, inputs[i]!.kind)) };
}
