import type { RedactedRecord, SourceImport } from "@friction/sources/core";
import { parseLosslessJson } from "../../core/json.ts";
import { limitedPayload, message, type CapturedRecord } from "./content.ts";
import {
  redactionVersion,
  redactSession,
  type Detect,
  type DisclosureCheck,
} from "../redaction/index.ts";

type Part = { kind: "text" | "data" | "result"; input: string };
function parts(record: CapturedRecord): Part[] {
  switch (record.kind) {
    case "request":
    case "agent":
      return [{ kind: "text", input: record.text }];
    case "action":
      return [
        { kind: "text", input: record.server },
        { kind: "text", input: record.tool },
        { kind: "data", input: record.argumentsJson },
      ];
    case "feedback": {
      const fields: Part[] = [];
      if (record.resultJson) fields.push({ kind: "result", input: record.resultJson });
      if (record.errorJson) fields.push({ kind: "data", input: record.errorJson });
      return fields;
    }
    case "omission":
      return [];
  }
  throw new Error("Unsupported Record");
}

type Session = Awaited<ReturnType<typeof redactSession>>;

// Only masked fields can cross into a Source. Apply storage limits after
// detection so even evidence beyond a truncation boundary protects copies.
function assemble(record: CapturedRecord, fields: Session["records"]): RedactedRecord {
  function preview(index: number) {
    const field = fields[index];
    if (!field) throw new Error("Missing masked field for Codex Record");
    return field.preview;
  }

  const { line, turn, timestamp } = record;
  const location = { line, turn, ...(timestamp && { timestamp }) };
  switch (record.kind) {
    case "request":
      return { ...location, kind: "request", ...message(preview(0), record.originalBytes) };
    case "agent":
      return {
        ...location,
        kind: "agent",
        phase: record.phase,
        ...message(preview(0), record.originalBytes),
      };
    case "action":
      return {
        ...location,
        kind: "action",
        server: preview(0),
        tool: preview(1),
        ...limitedPayload(preview(2), record.originalBytes),
      };
    case "feedback": {
      const payload =
        fields.length === 2
          ? JSON.stringify({
              result: parseLosslessJson(preview(0)),
              error: parseLosslessJson(preview(1)),
            })
          : preview(0);
      return {
        ...location,
        kind: "feedback",
        actionPosition: record.actionPosition,
        status: record.status,
        originalBytes: record.originalBytes,
        ...limitedPayload(payload, record.originalBytes),
      };
    }
    case "omission":
      return record;
  }
  throw new Error("Unsupported Record");
}

function assembleMasked(record: CapturedRecord, fields: Session["records"]) {
  const masked = assemble(record, fields);
  const redactions = new Map<string, NonNullable<RedactedRecord["redactions"]>[number]>();
  for (const field of fields)
    for (const { category, reason } of field.redactions)
      redactions.set(reason, { category, reason });
  return redactions.size ? { ...masked, redactions: [...redactions.values()] } : masked;
}

function source(externalId: string, records: RedactedRecord[]): SourceImport {
  const [first, ...rest] = records;
  if (!first) throw new Error("Missing Codex Records");
  return {
    type: "codex",
    externalId,
    importerVersion: "2",
    redactionVersion,
    records: [first, ...rest],
  };
}

export async function redactCodexRecords(
  id: string,
  records: CapturedRecord[],
  detect: Detect,
  disclosure?: DisclosureCheck,
) {
  const inputs: Part[] = [];
  const groups = records.map((record) => {
    const start = inputs.length;
    const end = inputs.push(...parts(record));
    return { record, start, end };
  });

  const session = await redactSession(inputs, detect, { disclosure });
  const masked = groups.map(({ record, start, end }) =>
    assembleMasked(record, session.records.slice(start, end)),
  );
  return source(id, masked);
}
