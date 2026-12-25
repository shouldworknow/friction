import type { AuthorizedWorkspaceId } from "@friction/access/core";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { Effect, Schema, Struct } from "effect";
import { InvalidSource, UnreadableRecord } from "../core/errors.ts";
import { recordRef, RedactedRecord, SourceId, SourceImport } from "../core/source.ts";
import { append, createSource, findSource, savedRecords } from "../persistence/history.ts";
import { currentAbsence } from "./absence.ts";
import { exposesCredential, type MatchesCredential } from "./disclosure.ts";

export function decodeSession(input: SourceImport) {
  return Schema.decodeUnknownEffect(SourceImport)(input, {
    onExcessProperty: "error",
  }).pipe(Effect.mapError(() => new InvalidSource()));
}

type SavedSource = Effect.Success<ReturnType<typeof findSource>>[number];

type SourceChange =
  | { outcome: "created"; added: number; absence: ReturnType<typeof currentAbsence> }
  | { outcome: "appended"; added: number; source: SavedSource }
  | { outcome: "duplicate" | "conflict"; added: 0; source: SavedSource };

export const compareSource = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  session: SourceImport,
  matches?: MatchesCredential,
) {
  const [source] = yield* findSource(workspaceId, session);
  if (!source) {
    const absence = currentAbsence(workspaceId, session);
    const change: SourceChange = { outcome: "created", added: session.records.length, absence };
    return { change, disclosureRefs: [] };
  }

  const { conflict, disclosureRefs } = yield* compareHistory(source, session.records, matches);
  return { change: changeTo(source, session, conflict), disclosureRefs };
});

function changeTo(source: SavedSource, session: SourceImport, conflict: boolean): SourceChange {
  if (conflict) return { outcome: "conflict", added: 0, source };
  const added = session.records.length - source.recordCount;
  if (added === 0) return { outcome: "duplicate", added, source };
  return { outcome: "appended", added, source };
}

const batchSize = 12;

// Compare in the application rather than in SQL. Even an edited session can contain
// newly suspected values that should never reach PostgreSQL before consent.
const compareHistory = Effect.fn(function* (
  { id, recordCount }: SavedSource,
  records: readonly RedactedRecord[],
  matches?: MatchesCredential,
) {
  let conflict = false;
  const disclosureRefs: string[] = [];

  for (let start = 1; start <= recordCount; start += batchSize) {
    const end = Math.min(recordCount, start + batchSize - 1);
    const batch = yield* loadRecords(id, start, end);
    const incomplete = batch.length !== end - start + 1;
    if (incomplete) conflict = true;

    for (const { position, record } of batch) {
      if (!sameEvidence(record, records[position - 1])) conflict = true;
      if (matches && (yield* exposesCredential(record, matches)))
        disclosureRefs.push(recordRef(id, position));
    }
  }

  return { conflict, disclosureRefs };
});

const loadRecords = Effect.fn(function* (id: SourceId, start: number, end: number) {
  const rows = yield* savedRecords(id, start, end);
  return yield* Effect.forEach(rows, ({ position, record }) =>
    Schema.decodeUnknownEffect(RedactedRecord)(record).pipe(
      Effect.map((decoded) => ({ position: Number(position), record: decoded })),
      Effect.mapError(() => new UnreadableRecord()),
    ),
  );
});

function sameEvidence(saved: RedactedRecord, next: RedactedRecord | undefined) {
  return next !== undefined && isDeepStrictEqual(evidence(saved), evidence(next));
}

function evidence(record: RedactedRecord) {
  return Struct.omit(record, ["redactions"]);
}

export const save = Effect.fn(function* (
  workspaceId: AuthorizedWorkspaceId,
  session: SourceImport,
  change: SourceChange,
) {
  const { outcome, added } = change;
  if (change.outcome === "duplicate" || change.outcome === "conflict")
    return { outcome, added, source: change.source };

  const source = change.outcome === "created" ? newSource(session) : change.source;
  if (outcome === "created") yield* createSource(workspaceId, source);

  const recordCount = session.records.length;
  yield* append(source.id, session, recordCount - added);
  return { outcome, added, source: { ...source, recordCount } };
});

function newSource({ type, externalId }: SourceImport) {
  return { id: SourceId.make(`src_${randomUUID()}`), type, externalId: externalId.toLowerCase() };
}
