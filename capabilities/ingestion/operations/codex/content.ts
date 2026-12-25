import { truncatedPayload } from "@friction/sources/core";
import * as Schema from "effect/Schema";
import { Predicate } from "effect";
import { cleanText, omitted, redacted } from "../../core/content.ts";
import { UnreadableLine } from "./unreadable.ts";

const object = Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Unknown));
const blocks = Schema.decodeUnknownSync(Schema.Array(Schema.Unknown));
const string = Schema.decodeUnknownSync(Schema.String);
const status = Schema.decodeUnknownSync(Schema.Literals(["completed", "failed"]));
const name = Schema.decodeUnknownSync(
  Schema.Trimmed.check(Schema.isNonEmpty(), Schema.isMaxLength(4096)),
);
type Fields = Record<string, unknown>;

// Measure the redacted field as it will appear inside the stored Record.
// Leave headroom for JSON escaping and PostgreSQL's 16 MiB DataRow limit.
function prefix(value: string) {
  if (Buffer.byteLength(JSON.stringify(value)) <= 4 * 1024 * 1024) return undefined;
  const bytes = Buffer.from(value).subarray(0, 1024 * 1024);
  // Streaming decode excludes any partial UTF-8 character at the boundary.
  return new TextDecoder().decode(bytes, { stream: true });
}

export function message(text: string, originalBytes: number) {
  const start = prefix(text);
  if (start === undefined) return { text };
  return { text: start, originalBytes, truncated: true as const };
}

export function messageContent(input: unknown) {
  const text = string(input);
  return { text: cleanText(text), originalBytes: Buffer.byteLength(text) };
}

export function messageText(input: unknown) {
  // Codex text parts are contiguous, including inside words and credentials.
  const parts: string[] = [];
  let previousWasText = false;
  for (const part of blocks(input)) {
    const block = object(part);
    const isText = name(block["type"]).toLowerCase() === "text";
    if (parts.length && !(previousWasText && isText)) parts.push("\n");
    parts.push(isText ? string(block["text"]) : omitted);
    previousWasText = isText;
  }
  return parts.join("");
}

export function limitedPayload(payloadJson: string, originalBytes: number) {
  const start = prefix(payloadJson);
  if (start === undefined) return { payloadJson };
  return {
    payloadJson: truncatedPayload(start),
    originalBytes,
    truncated: true as const,
  };
}

declare const JSON: typeof globalThis.JSON & { isRawJSON(value: unknown): boolean };

// Exclude private transport metadata and attachments before collecting evidence.
// Keep numbers lossless, and leave credential decisions to the session plan.
function capture(value: unknown): unknown {
  if (typeof value === "string") return cleanText(value);
  if (Array.isArray(value)) return value.map(capture);
  if (!Predicate.isObject(value) || JSON.isRawJSON(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, captureField(value, key, item)]),
  );
}

function captureField(value: Fields, key: string, item: unknown) {
  if (key === "_meta") return redacted;
  if (/^(blob|binary|base64|image_url|input_audio)$/i.test(key)) return omitted;
  const type = value["type"];
  if (key === "data" && typeof type === "string" && /^(image|audio|video)$/i.test(type))
    return omitted;
  return capture(item);
}

function resultBlock(value: unknown) {
  if (!Predicate.isObject(value)) return omitted;
  const type = value["type"];
  if (typeof type !== "string") return omitted;
  if (/^(text|resource|resource_link)$/i.test(type)) return value;
  const mimeType = value["mimeType"];
  return { type, data: omitted, ...(typeof mimeType === "string" && { mimeType }) };
}

export function actionContent(item: Fields) {
  // Codex can persist null in place of oversized arguments.
  const args = item["arguments"] === null ? null : object(item["arguments"]);
  return {
    server: cleanText(name(item["server"])),
    tool: cleanText(name(item["tool"])),
    argumentsJson: JSON.stringify(capture(args)),
    originalBytes: Buffer.byteLength(JSON.stringify(args)),
  };
}

function publicError(error: Fields) {
  string(error["message"]);
  return Object.fromEntries(
    Object.entries(error).map(([key, value]) => [
      key,
      ["message", "code", "data"].includes(key) ? value : redacted,
    ]),
  );
}

function publicResult(result: Fields) {
  const content = result["content"];
  if (Array.isArray(content)) return { ...result, content: content.map(resultBlock) };
  if (result["structuredContent"] == null) throw new UnreadableLine("noResult");
  return result;
}

function responseSize(result?: Fields, error?: Fields) {
  if (!result && !error) throw new UnreadableLine("noResult");
  return Buffer.byteLength(JSON.stringify(result && error ? { result, error } : (result ?? error)));
}

export function feedbackContent(item: Fields) {
  const result = item["result"] == null ? undefined : object(item["result"]);
  const error = item["error"] == null ? undefined : object(item["error"]);

  const failed = status(item["status"]) === "failed" || result?.["isError"] === true || !!error;
  return {
    status: failed ? ("failed" as const) : ("completed" as const),
    originalBytes: responseSize(result, error),
    resultJson: result && JSON.stringify(capture(publicResult(result))),
    errorJson: error && JSON.stringify(capture(publicError(error))),
  };
}

export type CapturedRecord = { line: number; turn: number; timestamp?: string } & (
  | ({ kind: "request" } & ReturnType<typeof messageContent>)
  | ({ kind: "agent"; phase: "intermediate" | "final" } & ReturnType<typeof messageContent>)
  | ({ kind: "action" } & ReturnType<typeof actionContent>)
  | ({ kind: "feedback"; actionPosition: number } & ReturnType<typeof feedbackContent>)
  | { kind: "omission"; reason: "interrupted" }
);
