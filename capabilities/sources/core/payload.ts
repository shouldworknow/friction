import * as Schema from "effect/Schema";
import { jsonString, type Passage } from "./json-passages.ts";

type Payload = { readonly payloadJson: string; readonly truncated?: true };

/** Keeps the start of a payload that's too long to save whole. */
export const truncatedPayload = (start: string) =>
  JSON.stringify({ truncated: true, preview: start });

const opening = truncatedPayload("").slice(0, -'""}'.length);

/** The start of a truncated payload, with its positions in the saved text. */
export function truncatedStart({ payloadJson, truncated }: Payload): Passage | undefined {
  if (!truncated || !payloadJson.startsWith(opening)) return undefined;
  return jsonString(payloadJson.slice(opening.length, -1), opening.length);
}

/** Keeps both parts of Feedback that holds a result and an error. */
export const failedPayload = (resultJson: string, errorJson: string) =>
  `{"result":${resultJson},"error":${errorJson}}`;

const isResult = Schema.is(Schema.Struct({ content: Schema.Array(Schema.Unknown) }));
const isTextBlock = Schema.is(
  Schema.Struct({ type: Schema.String.check(Schema.isPattern(/^text$/i)), text: Schema.String }),
);

/** The text blocks of an MCP result. */
export const textBlocks = (result: unknown) =>
  isResult(result) ? result.content.filter(isTextBlock) : [];
