import { Predicate } from "effect";
import { cleanText } from "../../core/content.ts";
import { parseLosslessJson } from "../../core/json.ts";
import { redactSpans, type Detection } from "../../core/redaction/engine.ts";
import { childField, rootField, type FieldContext } from "../../core/redaction/fields.ts";
import { resultBlocks } from "./blocks.ts";
import { detectBlocks, detectContext } from "./context.ts";
import { propagate, type DisclosureCheck, type OriginalField } from "./propagation.ts";
import { fieldDetections } from "./rules/fields.ts";

export const redactionVersion = "15";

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

// Keep each field in its original location. Only text blocks from the same
// MCP result share a scope for matching across field boundaries.
function extract(input: Input, scopes: OriginalField[][]) {
  const root = input.kind === "text" ? input.input : parse(input.input);
  const blocks = new Set(
    input.kind === "result" ? resultBlocks(root).map(({ block }) => block) : [],
  );
  const blockFields: OriginalField[] = [];
  if (blocks.size) scopes.push(blockFields);

  function leaf(text: string, context: FieldContext, kind: "text" | "block" | "number" = "text") {
    const field: OriginalField = { text, context, scalar: kind === "number", detections: [] };
    if (kind === "block") blockFields.push(field);
    else scopes.push([field]);
    return (render: Render, at: string) => render(field, at);
  }

  function visit(value: unknown, context = rootField, block = false): Build {
    if (typeof value === "string") return leaf(value, context, block ? "block" : "text");
    if (value === null || typeof value === "boolean") return () => value;
    if (Array.isArray(value)) {
      const items = value.map((item) => visit(item, context));
      return (render, at) => items.map((build, i) => build(render, at + "/" + i));
    }
    if (!Predicate.isObject(value) || JSON.isRawJSON(value)) {
      const text = JSON.stringify(value);
      const number = leaf(text, context, "number");
      return (render, at) => {
        const preview = number(render, at);
        return preview === text ? value : preview;
      };
    }
    return visitObject(value, context);
  }

  function visitObject(value: Record<string, unknown>, context: FieldContext) {
    const members: Member[] = [];
    for (const [name, item] of Object.entries(value)) {
      // Even an omitted key can identify a credential copied elsewhere in the session.
      const cleaned = cleanText(name);
      if (cleaned !== name) leaf(name, rootField);
      members.push({
        key: leaf(cleaned, rootField),
        build: visit(item, memberField(value, name, context), name === "text" && blocks.has(value)),
      });
    }
    return objectBuilder(members);
  }
  return visit(root);
}

function memberField(object: Record<string, unknown>, key: string, parent: FieldContext) {
  const alias = object["name"] ?? object["key"];
  return childField(parent, key === "value" && typeof alias === "string" ? alias : key);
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
  const builders = inputs.map((input) => ({ build: extract(input, scopes), kind: input.kind }));
  for (const fields of scopes) await identify(fields, detect);
  await propagate(scopes, disclosure);
  return { records: builders.map(({ build, kind }) => renderRecord(build, kind)) };
}
