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

/** How much of a Record's content the compact view shows, in characters. */
export const longestCompactContent = 200;

export function presentContent(
  record: RedactedRecord,
  view: View,
  contentOffset = 0,
): Presentation {
  if (view === "full") return full(retained(record), contentOffset);
  return view === "compact" ? start(retained(record)) : overview(record);
}

function overview(record: RedactedRecord): Presentation {
  const limit = 800;
  const content = retained(record);
  if (content.length <= limit) return { content };

  const isCall = record.kind === "action" || record.kind === "feedback";
  const summary = isCall ? summarizeJson(content) : content;
  return { content: shorten(summary, limit), shortened: true };
}

// A summary of a short call hides the values that tell two attempts apart. Show it as written.
function start(content: string): Presentation {
  if (content.length <= longestCompactContent) return { content };
  return { content: shorten(content, longestCompactContent), shortened: true };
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
