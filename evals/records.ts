import { findRecord, type AnalysisInput } from "@friction/analysis";
import { Schema } from "effect";

type Records = AnalysisInput["records"];

const isToolCall = Schema.is(
  Schema.Struct({
    tool: Schema.String,
    arguments: Schema.Struct({ issueId: Schema.optional(Schema.String) }),
  }),
);

export function callsTo(tool: string, records: Records) {
  return Object.entries(records).flatMap(([id, record]) =>
    isToolCall(record) && record.tool === tool ? [{ id, issueId: record.arguments.issueId }] : [],
  );
}

export function checkRecordsExist(records: Records, ids: readonly string[], kind: string) {
  for (const id of ids) {
    if (findRecord(records, id) === undefined) throw new Error(`Unknown ${kind}: ${id}`);
  }
}
