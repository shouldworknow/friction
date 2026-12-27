import { truncatedPayload } from "@friction/sources/core";
import * as Schema from "effect/Schema";
import { Predicate } from "effect";
import { cleanText, nonTextOmitted, redacted, unsavedContent } from "../../core/content.ts";
import { unreadable } from "./unreadable.ts";

const string = Schema.decodeUnknownSync(Schema.String);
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
  const members = Object.entries(value);
  return Object.fromEntries(
    members.map(([key, item]) => {
      // Only its own name describes a member here. In {"name": "blob", "value": "…"}, the value
      // stays, although it's omitted when the same object is serialized inside a text.
      const unsaved = unsavedContent(key, members);
      return [key, unsaved ? unsavedMarkers[unsaved] : capture(item)];
    }),
  );
}

const unsavedMarkers = { metadata: redacted, media: nonTextOmitted };

function resultBlock(value: unknown) {
  if (!Predicate.isObject(value)) return nonTextOmitted;
  const type = value["type"];
  if (typeof type !== "string") return nonTextOmitted;
  if (/^(text|resource|resource_link)$/i.test(type)) return value;
  const mimeType = value["mimeType"];
  return { type, data: nonTextOmitted, ...(typeof mimeType === "string" && { mimeType }) };
}

/** An MCP call. Its arguments are null if the agent didn't keep them. */
type McpCall = { server: string; tool: string; arguments: Fields | null };

export function actionContent({ server, tool, arguments: args }: McpCall) {
  return {
    server: cleanText(name(server)),
    tool: cleanText(name(tool)),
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
  if (result["structuredContent"] == null) throw unreadable("noResult");
  return result;
}

function responseSize(result?: Fields, error?: Fields) {
  if (!result && !error) throw unreadable("noResult");
  return Buffer.byteLength(JSON.stringify(result && error ? { result, error } : (result ?? error)));
}

/**
 * What came back from an MCP call: the server's result, an error in reaching it, or both. Either
 * can show that the call failed, whether or not the agent marked it as `failed`.
 */
type McpResponse = { failed?: boolean; result?: Fields | undefined; error?: Fields | undefined };

export function feedbackContent({ failed = false, result, error }: McpResponse) {
  const hasFailed = failed || result?.["isError"] === true || !!error;
  return {
    status: hasFailed ? ("failed" as const) : ("completed" as const),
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
