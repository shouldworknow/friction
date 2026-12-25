import { excerptAround } from "./characters.ts";
import { jsonPassages, jsonString, type Passage } from "./json-passages.ts";
import { matchRecord, type RedactedRecord } from "./source.ts";

type Interaction = { readonly server: string; readonly tool: string };
type Hit = {
  readonly field: "content" | "server" | "tool";
  readonly excerpt: string;
  readonly contentOffset?: number;
};

export function searchRecord(needle: string, record: RedactedRecord, interaction?: Interaction) {
  if (!needle) return undefined;
  const hits: Hit[] = [];
  for (const hit of findHits(needle, record, interaction)) {
    if (hits.length === 3) return { hits, moreHits: true };
    hits.push(hit);
  }
  return hits.length ? { hits, moreHits: false } : undefined;
}

function* findHits(
  needle: string,
  record: RedactedRecord,
  interaction?: Interaction,
): Generator<Hit> {
  const literal = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
  const excerptLength = 160;

  const { server = "", tool = "" } = (record.kind === "action" ? record : interaction) ?? {};
  for (const match of server.matchAll(literal))
    yield { field: "server", excerpt: excerptAround(server, match, excerptLength) };
  for (const match of tool.matchAll(literal))
    yield { field: "tool", excerpt: excerptAround(tool, match, excerptLength) };

  for (const { text, originalPosition } of passages(record)) {
    for (const match of text.matchAll(literal)) {
      const excerpt = excerptAround(text, match, excerptLength);
      yield { field: "content", excerpt, contentOffset: originalPosition(match.index) };
    }
  }
}

const passages = (record: RedactedRecord): Iterable<Passage> =>
  matchRecord(record, {
    request: message,
    agent: message,
    action: payload,
    feedback: payload,
    omission: () => [],
  });

function message({ text }: { text: string }): Passage[] {
  return [{ text, originalPosition: (index) => index }];
}

function* payload(record: { payloadJson: string; truncated?: true }): Generator<Passage> {
  const preview = record.truncated && truncatedPreview(record.payloadJson);
  if (!preview) {
    yield* jsonPassages(record.payloadJson);
    return;
  }

  for (const { text, originalPosition } of jsonPassages(preview.text))
    yield { text, originalPosition: (index) => preview.originalPosition(originalPosition(index)) };
}

function truncatedPreview(payloadJson: string) {
  const opening = '{"truncated":true,"preview":';
  if (!payloadJson.startsWith(opening)) return undefined;
  return jsonString(payloadJson.slice(opening.length, -1), opening.length);
}
