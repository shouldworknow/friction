import { Schema } from "effect";

const isCall = Schema.is(Schema.Struct({ result: Schema.String }));
const isModelReply = Schema.is(Schema.Struct({ request: Schema.String }));

export function responseId(record: Schema.Json) {
  return isCall(record) ? record.result : undefined;
}

export function requestId(records: Schema.JsonObject, id: string) {
  // REF holds only the text of a reflection. REFLECTION also names its request.
  const reply = records[id.replace(/\.REF$/, ".REFLECTION")];
  return isModelReply(reply) ? reply.request : undefined;
}

function qualifyLink<T extends Schema.Json>(record: T, prefix: string): T {
  if (isCall(record)) return Object.assign({}, record, { result: prefix + record.result });
  if (isModelReply(record)) return Object.assign({}, record, { request: prefix + record.request });
  return record;
}

export function qualifyRecords<T extends Schema.Json>(
  records: Readonly<Record<string, T>>,
  prefix: string,
) {
  const entries = Object.entries(records).map(
    ([id, record]) => [prefix + id, qualifyLink(record, prefix)] as const,
  );
  return Object.fromEntries(entries);
}
