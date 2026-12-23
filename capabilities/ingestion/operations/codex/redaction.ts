import type { RedactedRecord, SourceImport } from "@friction/sources/core";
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

// Only masked fields can cross into a Source. Apply storage limits after
// detection so even evidence beyond a truncation boundary protects copies.
function assemble(record: CapturedRecord, values: string[]): RedactedRecord {
  const { line, turn, timestamp } = record;
  const location = { line, turn, ...(timestamp && { timestamp }) };
  switch (record.kind) {
    case "request":
      return { ...location, kind: "request", ...message(values[0]!, record.originalBytes) };
    case "agent":
      return {
        ...location,
        kind: "agent",
        phase: record.phase,
        ...message(values[0]!, record.originalBytes),
      };
    case "action":
      return {
        ...location,
        kind: "action",
        server: values[0]!,
        tool: values[1]!,
        ...limitedPayload(values[2]!, record.originalBytes),
      };
    case "feedback": {
      const payload =
        values.length === 2 ? '{"result":' + values[0] + ',"error":' + values[1] + "}" : values[0]!;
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

type Session = Awaited<ReturnType<typeof redactSession>>;
function assembleMasked(record: CapturedRecord, fields: Session["records"]) {
  const masked = assemble(
    record,
    fields.map((field) => field.preview),
  );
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
  const groups = records.map(parts);
  const session = await redactSession(groups.flat(), detect, { disclosure });
  let offset = 0;
  const masked = records.map((record, i) => {
    const start = offset;
    offset += groups[i]!.length;
    return assembleMasked(record, session.records.slice(start, offset));
  });
  return source(id, masked);
}
