import { prefix, shorten, startsCharacter } from "./characters.ts";
import { summarizeJson } from "./json-summary.ts";
import type { View } from "./read-request.ts";
import { matchRecord, type RedactedRecord } from "./source.ts";

type Presentation = {
  readonly content: string;
  readonly shortened?: true;
  readonly contentOffset?: number;
  readonly nextContentOffset?: number;
};

const retained = (record: RedactedRecord) =>
  matchRecord(record, {
    request: ({ text }) => text,
    agent: ({ text }) => text,
    action: ({ payloadJson }) => payloadJson,
    feedback: ({ payloadJson }) => payloadJson,
    omission: ({ reason }) => reason,
  });

// How much of long content each shortened view keeps, in UTF-16 units.
const limits = { overview: 800, compact: 200 };

export function presentContent(
  record: RedactedRecord,
  view: View,
  contentOffset = 0,
): Presentation {
  return view === "full" ? full(retained(record), contentOffset) : shortened(record, limits[view]);
}

function shortened(record: RedactedRecord, limit: number): Presentation {
  const content = retained(record);
  if (content.length <= limit) return { content };

  const isCall = record.kind === "action" || record.kind === "feedback";
  const summary = isCall ? summarizeJson(content) : content;
  return { content: shorten(summary, limit), shortened: true };
}

function full(content: string, contentOffset: number): Presentation {
  const chunk = firstChunk(content.slice(contentOffset));
  const end = contentOffset + chunk.length;
  return {
    content: chunk,
    contentOffset,
    ...(end < content.length ? { nextContentOffset: end } : {}),
  };
}

function firstChunk(content: string) {
  let chunk = prefix(content, 8000);
  const encodedBytes = () => Buffer.byteLength(JSON.stringify(chunk));
  while (encodedBytes() > 12_000) chunk = prefix(chunk, Math.floor(chunk.length / 2));
  return chunk;
}

export function canContinueAt(record: RedactedRecord, offset: number) {
  const content = retained(record);
  const isWithin = Number.isInteger(offset) && offset > 0 && offset < content.length;
  return offset === 0 || (isWithin && startsCharacter(content, offset));
}
