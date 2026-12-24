import { matchRecord, type RedactedRecord } from "./source.ts";

type Presentation = {
  content: string;
  shortened?: true;
  contentOffset?: number;
  nextContentOffset?: number;
};

const retained = (record: RedactedRecord) =>
  matchRecord(record, {
    request: ({ text }) => text,
    agent: ({ text }) => text,
    action: ({ payloadJson }) => payloadJson,
    feedback: ({ payloadJson }) => payloadJson,
    omission: ({ reason }) => reason,
  });

export function presentContent(
  record: RedactedRecord,
  view: "overview" | "full",
  contentOffset = 0,
): Presentation {
  const content = retained(record);
  if (view === "overview") {
    if (content.length <= 800) return { content };
    const isCall = record.kind === "action" || record.kind === "feedback";
    const summary = isCall
      ? `${Buffer.byteLength(content)} bytes ${describe(JSON.parse(content), 0)}`
      : content;
    return { content: shorten(summary, 800), shortened: true };
  }
  return full(content, contentOffset);
}

function full(content: string, contentOffset: number): Presentation {
  let chunk = prefix(content.slice(contentOffset), 8000);
  while (Buffer.byteLength(JSON.stringify(chunk)) > 12000) {
    chunk = prefix(chunk, Math.floor(chunk.length / 2));
  }
  const end = contentOffset + chunk.length;
  return {
    content: chunk,
    contentOffset,
    ...(end < content.length ? { nextContentOffset: end } : {}),
  };
}

export function canContinueAt(record: RedactedRecord, offset: number) {
  const text = retained(record);
  if (offset === 0) return true;
  if (!Number.isInteger(offset) || offset < 0 || offset >= text.length) return false;
  // Retained content is well-formed. A high surrogate starts a pair.
  const previous = text.charCodeAt(offset - 1);
  return previous < 0xd800 || previous > 0xdbff;
}

function prefix(text: string, limit: number) {
  const start = text.slice(0, limit);
  return start.isWellFormed() ? start : start.slice(0, -1);
}

function shorten(text: string, limit: number) {
  return text.length <= limit ? text : prefix(text, limit - 1) + "…";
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
