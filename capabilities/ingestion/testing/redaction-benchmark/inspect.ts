import type { Unit } from "./cases/cases.ts";

// Compare original numeric tokens, even when two IDs round to the same JS number.
class Numeric {
  readonly token: string;
  constructor(token: string) {
    this.token = token;
  }
}

function parse(json: string): unknown {
  return JSON.parse(json, (_key: string, value: unknown, context?: { source: string }) =>
    typeof value === "number" ? new Numeric(context?.source ?? String(value)) : value,
  );
}

function decodeEmbedded(unit: Unit, fields: Map<string, string>) {
  const format = unit.embedded;
  if (!format) throw new Error("Missing format");
  const field = fields.get(format.at ?? "");
  if (!field?.startsWith(format.prefix)) throw new Error("Missing document");
  let value: unknown = field.slice(format.prefix.length);
  for (let level = 0; level < format.depth; level++) {
    if (typeof value !== "string") throw new Error("Missing encoded JSON");
    value = parse(value);
  }
  return value;
}

export function inspect(unit: Unit, input: string) {
  const fields = new Map<string, string>();
  const shape = new Map<string, string>();
  function visit(path: string, value: unknown) {
    if (typeof value === "string") {
      fields.set(path, value);
      shape.set(path, path.endsWith("/type") ? `type:${value}` : "string");
    } else if (value instanceof Numeric) {
      shape.set(path, `number:${value.token}`);
    } else if (typeof value === "object" && value !== null) {
      shape.set(path, Array.isArray(value) ? "array" : "object");
      for (const [key, child] of Object.entries(value)) {
        visit(`${path}/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`, child);
      }
    } else shape.set(path, String(value));
  }
  visit("", unit.kind === "text" ? input : parse(input));
  if (unit.embedded) visit("#", decodeEmbedded(unit, fields));
  return { fields, shape };
}

export function validate(unit: Unit) {
  const before = inspect(unit, unit.input);
  if (!unit.checks.length) throw new Error("Empty expectations");
  for (const target of unit.checks) {
    const field = before.fields.get(target.at ?? "");
    if (!target.value || field?.split(target.value).length !== 2)
      throw new Error("Each target must identify one occurrence in its input field");
  }
  return before;
}
