import { Predicate } from "effect";
import { cleanText } from "../../core/content.ts";
import { parseLosslessJson } from "../../core/json.ts";
import type { Detection } from "../../core/redaction/engine.ts";
import { childField, rootField, type FieldContext } from "../../core/redaction/fields.ts";
import { resultBlocks } from "./blocks.ts";
import { itemField } from "./rules/command-options.ts";

declare const JSON: typeof globalThis.JSON & { isRawJSON(value: unknown): boolean };

export type Input = { kind: "text" | "data" | "result"; input: string };

export type OriginalField = {
  text: string;
  context: FieldContext;
  scalar?: boolean;
  detections: Detection[];
};

type Render = (field: OriginalField, at: string, keyIndex?: number) => string;
export type Build = (render: Render, at: string) => unknown;

// Keep each field in its original location. Only text blocks from the same
// MCP result share a scope for matching across field boundaries.
export function extractFields(input: Input, scopes: OriginalField[][]) {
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
      const items = value.map((item, i) =>
        visit(item, itemField(context, value[i - 1], itemText(item))),
      );
      return (render, at) => items.map((build, i) => build(render, `${at}/${i}`));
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

function itemText(item: unknown) {
  if (typeof item === "string") return item;
  return typeof item === "number" || JSON.isRawJSON(item) ? JSON.stringify(item) : undefined;
}

function memberField(object: Record<string, unknown>, key: string, parent: FieldContext) {
  const alias = object["name"] ?? object["key"];
  return childField(parent, key === "value" && typeof alias === "string" ? alias : key);
}

type Member = {
  key: (render: Render, at: string) => string;
  build: Build;
};
function unique(fields: Map<string, unknown>, name: string) {
  let key = name;
  for (let n = 2; fields.has(key); n++) key = `${name} ${n}`;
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
        `${at}/${name.replaceAll("~", "~0").replaceAll("/", "~1")}`,
      );
      preview.set(name, child);
    }
    return Object.fromEntries(preview);
  };
}

function parse(input: string): unknown {
  try {
    return parseLosslessJson(input);
  } catch {
    throw new Error("Invalid structured Record");
  }
}
