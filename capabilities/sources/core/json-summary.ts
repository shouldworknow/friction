import { shorten } from "./characters.ts";

/** Describes a JSON text's size, shape and first values, with errors and messages first. */
export function summarizeJson(json: string) {
  return `${Buffer.byteLength(json)} bytes ${describe(JSON.parse(json), 0)}`;
}

function describe(value: unknown, depth: number): string {
  if (typeof value === "string") {
    if (value.length <= 120) return JSON.stringify(value);
    return `${JSON.stringify(shorten(value, 64))} (${Buffer.byteLength(value)} bytes)`;
  }
  // Parsing JSON numbers can round large identifiers. Show only their type.
  if (typeof value === "number") return "number";
  if (typeof value !== "object" || value === null) return String(value);
  return Array.isArray(value) ? describeArray(value, depth) : describeObject(value, depth);
}

function describeArray(value: readonly unknown[], depth: number): string {
  const count = value.length === 1 ? "1 item" : `${value.length} items`;
  if (depth >= 4 || !value.length) return count;
  const sample = value.slice(0, 3).map((item) => describe(item, depth + 1));
  if (value.length > sample.length) sample.push("…");
  return `${count} [${sample.join(", ")}]`;
}

function describeObject(value: object, depth: number) {
  const keys = Object.keys(value);
  if (depth >= 4) return `object (${keys.length} keys)`;
  const priority = /^(errors?|warnings?|isError|message|content|type|text)$/i;
  const first = keys.filter((key) => priority.test(key));
  const rest = keys.filter((key) => !priority.test(key));
  const fields = first
    .concat(rest)
    .slice(0, 8)
    .map((key) => {
      const item: unknown = Reflect.get(value, key);
      return `${JSON.stringify(shorten(key, 48))}: ${describe(item, depth + 1)}`;
    });
  if (keys.length > fields.length) fields.push("…");
  return `{${fields.join(", ")}}`;
}
