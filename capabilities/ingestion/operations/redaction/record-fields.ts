import { textBlocks } from "@friction/sources/core";
import { Predicate } from "effect";
import { cleanText, unsavedMarker } from "../../core/content.ts";
import { parseLosslessJson } from "../../core/json.ts";
import type { Detection } from "../../core/redaction/engine.ts";
import {
  childField,
  memberLabels,
  rootField,
  type FieldContext,
} from "../../core/redaction/fields.ts";
import { itemField } from "../../core/redaction/rules/command-options.ts";
import { curlItems, isCurl } from "../../core/redaction/rules/curl.ts";

declare const JSON: typeof globalThis.JSON & { isRawJSON(value: unknown): boolean };

export type FieldInput = { kind: "text" | "data" | "result"; input: string };

export type OriginalField = {
  text: string;
  context: FieldContext;
  scalar?: boolean;
  /** What the command that the text belongs to says about it. */
  inCommand: Detection[];
};

/** A field that was inspected for credentials, even if none were found. */
export type InspectedField = { original: OriginalField; detections: Detection[] };

type Place = {
  kind?: "text" | "block" | "number";
  besideCurl?: boolean;
  inCommand?: OriginalField["inCommand"] | undefined;
};

type Render = (field: OriginalField, at: string, keyIndex?: number) => string;
export type Build = (render: Render, at: string) => unknown;

// Keep each field in its original location. Only text blocks from the same
// MCP result share a scope for matching across field boundaries.
export function extractFields(input: FieldInput, scopes: OriginalField[][]) {
  const root = input.kind === "text" ? input.input : parse(input.input);
  const blocks = new Set<unknown>(input.kind === "result" ? textBlocks(root) : []);
  const blockFields: OriginalField[] = [];
  if (blocks.size) scopes.push(blockFields);

  function leaf(text: string, context: FieldContext, { kind, inCommand = [] }: Place = {}) {
    const field: OriginalField = { text, context, scalar: kind === "number", inCommand };
    if (kind === "block") blockFields.push(field);
    else scopes.push([field]);
    return (render: Render, at: string) => render(field, at);
  }

  function visit(value: unknown, context = rootField, place: Place = {}): Build {
    if (typeof value === "string") return leaf(value, context, place);
    if (value === null || typeof value === "boolean") return () => value;
    if (Array.isArray(value)) {
      const inCommand = curlItems(value, place.besideCurl);
      const items = value.map((item, i) =>
        visit(item, itemField(context, value[i - 1], itemText(item)), { inCommand: inCommand[i] }),
      );
      return (render, at) => items.map((build, i) => build(render, `${at}/${i}`));
    }
    if (!Predicate.isObject(value) || JSON.isRawJSON(value)) {
      const text = JSON.stringify(value);
      const number = leaf(text, context, { kind: "number" });
      return (render, at) => {
        const preview = number(render, at);
        return preview === text ? value : preview;
      };
    }
    return visitObject(value, context);
  }

  function visitObject(value: Record<string, unknown>, context: FieldContext) {
    const members: Member[] = [];
    const entries = Object.entries(value);
    const besideCurl = Object.values(value).some(isCurl);
    for (const [name, item] of entries) {
      // Even an omitted key can identify a credential copied elsewhere in the session.
      const cleaned = cleanText(name);
      if (cleaned !== name) leaf(name, rootField);
      const labels = memberLabels(name, entries);
      const kind = name === "text" && blocks.has(value) ? "block" : "text";
      const build = visit(item, childField(context, ...labels), { kind, besideCurl });
      // What a member's own name says was left out before.
      const described = labels.filter((label) => label !== name);
      const marker = unsavedMarker(described, entries);
      members.push({
        key: leaf(cleaned, rootField),
        build: marker === undefined ? build : standingIn(marker, build),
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

/** Leaves a value out, but still says which credentials it held. They can be copied elsewhere. */
function standingIn(marker: string, build: Build): Build {
  return (render, at) => {
    build(render, at);
    return marker;
  };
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
