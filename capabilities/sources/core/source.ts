import * as Schema from "effect/Schema";

export const SourceId = Schema.String.check(
  Schema.isPattern(/^src_[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/),
).pipe(Schema.brand("SourceId"));
export type SourceId = typeof SourceId.Type;

export type Citation = { readonly id: SourceId; readonly position: number };

/** What the refs of a Source's Records start with, and those of no other Source. */
export const recordRefStart = (sourceId: SourceId) => `${sourceId}.R`;

export function recordRef(sourceId: SourceId, position: number | string) {
  return `${recordRefStart(sourceId)}${position}`;
}

export function parseRecordRef(ref: string): Citation | undefined {
  const match = /^([^.]+)\.R([1-9]\d*)$/.exec(ref);
  if (!match || !Schema.is(SourceId)(match[1])) return undefined;
  const position = Number(match[2]);
  return Number.isSafeInteger(position) ? { id: match[1], position } : undefined;
}

const text = Schema.String.check(
  Schema.makeFilter((value) => !value.includes("\0") && value.isWellFormed()),
);
const nonempty = text.check(Schema.isNonEmpty());
const positive = Schema.Int.check(Schema.isGreaterThan(0));
export const RecordKind = Schema.Literals(["agent", "request", "action", "feedback", "omission"]);
export const CallStatus = Schema.Literals(["completed", "failed"]);
export const RedactionCategory = Schema.Literals(["credential", "email", "home", "omission"]);
export type RedactionCategory = typeof RedactionCategory.Type;
const provenance = {
  turn: positive,
  line: positive,
  timestamp: Schema.optionalKey(nonempty),
  originalBytes: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  truncated: Schema.optionalKey(Schema.Literal(true)),
  redactions: Schema.optionalKey(
    Schema.Array(Schema.Struct({ category: RedactionCategory, reason: nonempty })),
  ),
};

// Keep redacted MCP payloads as JSON text across the JS/SQL boundary. Parsing
// and re-encoding them as JS values can round identifiers larger than 2^53.
const payloadJson = text.check(
  Schema.makeFilter((value) => {
    try {
      JSON.parse(value);
      return true;
    } catch {
      return false;
    }
  }),
);

const kindsWithoutPayload = [
  Schema.Struct({ ...provenance, kind: Schema.Literal("request"), text }),
  Schema.Struct({
    ...provenance,
    kind: Schema.Literal("agent"),
    phase: Schema.Literals(["intermediate", "final"]),
    text,
  }),
  Schema.Struct({
    ...provenance,
    kind: Schema.Literal("omission"),
    reason: Schema.Literal("interrupted"),
  }),
] as const;
const action = { ...provenance, kind: Schema.Literal("action"), server: nonempty, tool: nonempty };
const feedback = { ...provenance, kind: Schema.Literal("feedback"), actionPosition: positive };

const recordKinds = Schema.Union([
  ...kindsWithoutPayload,
  Schema.Struct({ ...action, payloadJson }),
  Schema.Struct({ ...feedback, status: CallStatus, payloadJson }),
]).pipe(Schema.toTaggedUnion("kind"));
/** Handles each kind of Record, so a kind without a handler fails to compile. */
export const matchRecord = recordKinds.match;

const measuredWhenTruncated = Schema.makeFilter(
  (record: { truncated?: true; originalBytes?: number }) =>
    !record.truncated || record.originalBytes !== undefined,
);

export const RedactedRecord = recordKinds.check(measuredWhenTruncated);
export type RedactedRecord = typeof RedactedRecord.Type;

/** What a timeline needs of a Record. Of the payloads, that's only what a failed call answered. */
export const TimelineRecord = Schema.Union([
  ...kindsWithoutPayload,
  Schema.Struct(action),
  Schema.Struct({ ...feedback, status: Schema.Literal("completed") }),
  Schema.Struct({ ...feedback, status: Schema.Literal("failed"), payloadJson }),
]).check(measuredWhenTruncated);
export type TimelineRecord = typeof TimelineRecord.Type;

// Input order is the order selected by the importer. A response can arrive
// after any number of intervening Records, but belongs to exactly one call.
function linkedActions(records: readonly RedactedRecord[]) {
  const open = new Set<number>();
  for (const [index, record] of records.entries()) {
    if (record.kind === "action") open.add(index + 1);
    if (record.kind === "feedback") {
      if (!open.delete(record.actionPosition)) return false;
      if (records[record.actionPosition - 1]?.turn !== record.turn) return false;
    }
  }
  return open.size === 0;
}

function validTurns(records: readonly RedactedRecord[]) {
  return (
    records.at(-1)?.kind !== "omission" &&
    records.every((record, index) => {
      const previous = records[index - 1];
      if (!previous || previous.turn < record.turn) return true;
      return (
        previous.turn === record.turn && previous.kind !== "omission" && record.kind !== "omission"
      );
    })
  );
}

/** The coding agent whose session a Source holds. */
export const SourceType = Schema.Literals(["codex", "claude"]);
export type SourceType = typeof SourceType.Type;

export const SourceImport = Schema.Struct({
  type: SourceType,
  externalId: Schema.String.check(Schema.isUUID()),
  importerVersion: nonempty,
  redactionVersion: nonempty,
  records: Schema.NonEmptyArray(RedactedRecord).check(
    Schema.makeFilter(validTurns),
    Schema.makeFilter(linkedActions),
  ),
});
export type SourceImport = typeof SourceImport.Type;
