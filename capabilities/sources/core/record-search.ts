import { matchRecord, type RedactedRecord } from "./source.ts";

type Interaction = { server: string; tool: string };
type Hit = {
  field: "content" | "server" | "tool";
  excerpt: string;
  contentOffset?: number;
};

// Each JSON escape, including a \uXXXX surrogate, decodes to one UTF-16 unit.
function jsonOffset(token: string, index: number) {
  let offset = 1;
  for (let i = 0; i < index; i++) {
    if (token[offset] === "\\") offset += token[offset + 1] === "u" ? 6 : 2;
    else offset++;
  }
  return offset;
}

// The preview can end inside a string, even in a JSON escape. Match the
// complete prefix of that token without inventing the missing character.
const tokens =
  /"((?:[^"\\]|\\(?:u[\da-fA-F]{4}|[^u]))*)(?:"|(?:\\(?:u[\da-fA-F]{0,3})?)?$)|[^\s,:[\]{}"]+/g;

function* payloadFields(json: string) {
  for (const token of json.matchAll(tokens)) {
    const inner = token[1];
    if (inner === undefined) yield { text: token[0], start: token.index };
    else if (inner.includes("\\"))
      yield { text: String(JSON.parse('"' + inner + '"')), start: token.index, escaped: token[0] };
    else yield { text: inner, start: token.index + 1 };
  }
}

type Part = {
  text: string;
  start: number;
  escaped?: string;
  wrapper?: { encoded: string; start: number };
};

const content = (record: RedactedRecord): Iterable<Part> =>
  matchRecord(record, {
    request: ({ text }) => [{ text, start: 0 }],
    agent: ({ text }) => [{ text, start: 0 }],
    action: payload,
    feedback: payload,
    omission: () => [],
  });

function* payload(record: Extract<RedactedRecord, { payloadJson: string }>) {
  // A truncated payload wraps a partial JSON document in a JSON string.
  // Search its original tokens and map hits back through both escape layers.
  const wrapper = '{"truncated":true,"preview":';
  if (record.truncated && record.payloadJson.startsWith(wrapper)) {
    const encoded = record.payloadJson.slice(wrapper.length, -1);
    const preview = String(JSON.parse(encoded));
    for (const part of payloadFields(preview))
      yield { ...part, wrapper: { encoded, start: wrapper.length } };
  } else yield* payloadFields(record.payloadJson);
}

function hitOffset(part: Omit<Part, "text">, index: number) {
  const offset = part.start + (part.escaped ? jsonOffset(part.escaped, index) : index);
  return part.wrapper ? part.wrapper.start + jsonOffset(part.wrapper.encoded, offset) : offset;
}

function excerpt(text: string, match: RegExpExecArray) {
  const limit = 160;
  const padding = Math.max(0, Math.floor((limit - match[0].length) / 2));
  const start = Math.max(0, Math.min(match.index - padding, text.length - limit));
  // Drop a partial surrogate pair at either edge.
  return text.slice(start, start + limit).replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/g, "");
}

function* fields(record: RedactedRecord, interaction?: Interaction) {
  const call = record.kind === "action" ? record : interaction;
  if (call) {
    yield { field: "server" as const, text: call.server };
    yield { field: "tool" as const, text: call.tool };
  }
  for (const part of content(record)) yield { field: "content" as const, ...part };
}

export function searchRecord(needle: string, record: RedactedRecord, interaction?: Interaction) {
  if (!needle) return undefined;
  const literal = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
  const hits: Hit[] = [];
  for (const part of fields(record, interaction)) {
    const { field, text } = part;
    for (const match of text.matchAll(literal)) {
      if (hits.length === 3) return { hits, moreHits: true };
      const hit: Hit = { field, excerpt: excerpt(text, match) };
      if (field === "content") {
        hit.contentOffset = hitOffset(part, match.index);
      }
      hits.push(hit);
    }
  }
  return hits.length ? { hits, moreHits: false } : undefined;
}
