import type { RedactedRecord, SourceImport } from "@friction/sources/core";
import { Match, Struct } from "effect";
import { parseLosslessJson } from "../../core/json.ts";
import {
  redactionVersion,
  redactSession,
  type Detect,
  type DisclosureCheck,
} from "../redaction/index.ts";
import type { Input } from "../redaction/record-fields.ts";
import { limitedPayload, message, type CapturedRecord } from "./content.ts";

type Redaction = NonNullable<RedactedRecord["redactions"]>[number];
type TextField<Captured> = Captured extends unknown
  ? { [Key in keyof Captured]-?: string extends Captured[Key] ? Key : never }[keyof Captured]
  : never;

// The type asks for every field that can hold text, so a new one can't skip masking.
const fieldKinds = {
  text: "text",
  server: "text",
  tool: "text",
  argumentsJson: "data",
  resultJson: "result",
  errorJson: "data",
} satisfies Record<Exclude<TextField<CapturedRecord>, "timestamp">, Input["kind"]>;
type CapturedTexts = { kind: string } & { [Name in keyof typeof fieldKinds]?: string | undefined };

export async function redactCodexRecords(
  externalId: string,
  captured: CapturedRecord[],
  detect: Detect,
  disclosure?: DisclosureCheck,
): Promise<SourceImport> {
  const [first, ...rest] = await maskRecords(captured, detect, disclosure);
  if (!first) throw new Error("Missing Codex Records");
  return {
    type: "codex",
    externalId,
    importerVersion: "2",
    redactionVersion,
    records: [first, ...rest],
  };
}

async function maskRecords(
  captured: CapturedRecord[],
  detect: Detect,
  disclosure?: DisclosureCheck,
) {
  const fields = captured.flatMap(textFields);
  const session = await redactSession(fields, detect, { disclosure });
  const masked = fields.map((field, index) => {
    const result = session.records[index];
    if (!result) throw new Error("Missing masked field for Codex Record");
    return { ...field, ...result };
  });

  const byRecord = Map.groupBy(masked, ({ record }) => record);
  return captured.map((record) => maskedRecord(record, byRecord.get(record) ?? []));
}

function textFields(record: CapturedRecord) {
  const texts: CapturedTexts = record;
  return Struct.keys(fieldKinds).flatMap((name) => {
    const input = texts[name];
    return input === undefined ? [] : [{ record, name, kind: fieldKinds[name], input }];
  });
}

type MaskedField = { name: string; preview: string; redactions: Redaction[] };

function maskedRecord(record: CapturedRecord, fields: MaskedField[]): RedactedRecord {
  const previews = Object.fromEntries(fields.map(({ name, preview }) => [name, preview]));
  const stored = storedRecord({ ...record, ...previews });

  const redactions = distinctReasons(fields.flatMap((field) => field.redactions));
  return redactions.length ? { ...stored, redactions } : stored;
}

function distinctReasons(redactions: Redaction[]) {
  const reasons = new Map(redactions.map(({ category, reason }) => [reason, { category, reason }]));
  return [...reasons.values()];
}

// Storage limits come after masking, so that a credential in the part that's
// cut off still protects its copies.
function storedRecord(masked: CapturedRecord) {
  return Match.value(masked).pipe(
    Match.withReturnType<RedactedRecord>(),
    Match.discriminatorsExhaustive("kind")({
      request: storedMessage,
      agent: storedMessage,
      action: ({ argumentsJson, originalBytes, ...rest }) => ({
        ...rest,
        ...limitedPayload(argumentsJson, originalBytes),
      }),
      feedback: ({ resultJson, errorJson, ...rest }) => ({
        ...rest,
        ...limitedPayload(feedbackPayload(resultJson, errorJson), rest.originalBytes),
      }),
      omission: (record) => record,
    }),
  );
}

function storedMessage<Message extends { text: string; originalBytes: number }>(masked: Message) {
  const { text, originalBytes, ...rest } = masked;
  return { ...rest, ...message(text, originalBytes) };
}

function feedbackPayload(resultJson?: string, errorJson?: string) {
  if (resultJson !== undefined && errorJson !== undefined)
    return JSON.stringify({
      result: parseLosslessJson(resultJson),
      error: parseLosslessJson(errorJson),
    });

  const payloadJson = resultJson ?? errorJson;
  if (payloadJson === undefined) throw new Error("Missing result or error in Codex Feedback");
  return payloadJson;
}
