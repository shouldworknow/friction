import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { Effect, Schema, Struct } from "effect";
import { RedactedRecord, SourceImport } from "../core/source.ts";
import { append, createSource, findSource, savedRecords } from "../persistence/history.ts";
import { disclosureError, possibleDisclosure, type MatchesCredential } from "./disclosure.ts";

function evidence(record: RedactedRecord) {
  return Struct.omit(record, ["redactions", "acknowledgedWarnings"]);
}

// Bring the saved prefix to the preview. Even an edited prefix can contain
// newly suspected values that should never reach PostgreSQL before consent.
const compareHistory = Effect.fn(function* (
  id: string,
  count: number,
  records: readonly RedactedRecord[],
  matches?: MatchesCredential,
) {
  let conflict = records.length < count;
  const disclosureRefs: string[] = [];
  const batchSize = 12;
  for (let start = 1; start <= count; start += batchSize) {
    const end = Math.min(count, start + batchSize - 1);
    const rows = yield* savedRecords(id, start, end);
    if (rows.length !== end - start + 1) conflict = true;
    for (const { position, record } of rows) {
      const saved = yield* Schema.decodeUnknownEffect(RedactedRecord)(record).pipe(
        Effect.mapError(() => "Invalid saved Record."),
      );
      const next = records[Number(position) - 1];
      if (!next || !isDeepStrictEqual(evidence(saved), evidence(next))) conflict = true;
      // Only preview checks disclosures, including copies in unchanged Records.
      if (!matches) continue;
      const exposed = yield* Effect.tryPromise({
        try: () => possibleDisclosure(saved, matches),
        catch: () => disclosureError,
      });
      if (exposed) disclosureRefs.push(id + ".R" + position);
    }
  }
  return { conflict, disclosureRefs };
});

export function decodeSession(input: SourceImport) {
  return Schema.decodeUnknownEffect(SourceImport)(input, {
    onExcessProperty: "error",
  }).pipe(Effect.mapError(() => "Invalid redacted Source."));
}

// First-import previews have no Source ID to recheck. Share a generation
// under the Workspace lock until removal makes the session absent again.
// Only live previews in this server keep the generation alive.
type Absence = { key: string; generation: symbol };
const absent = new Set<WeakRef<Absence>>();

export function absence(
  workspaceId: string,
  session: { type: string; externalId: string },
  retire = false,
) {
  const key = workspaceId + "/" + session.type + "/" + session.externalId.toLowerCase();
  for (const ref of absent) {
    const marker = ref.deref();
    if (!marker) absent.delete(ref);
    else if (marker.key === key) {
      if (retire) absent.delete(ref);
      return marker;
    }
  }
  const marker = { key, generation: Symbol() };
  if (!retire) absent.add(new WeakRef(marker));
  return marker;
}

export const compareSource = Effect.fn(function* (
  workspaceId: string,
  session: SourceImport,
  matches?: MatchesCredential,
) {
  const [existing] = yield* findSource(workspaceId, session);
  const count = session.records.length;
  if (!existing)
    return {
      change: {
        outcome: "created",
        existing,
        added: count,
        absence: absence(workspaceId, session),
      },
      disclosureRefs: [],
    } as const;
  const { conflict, disclosureRefs } = yield* compareHistory(
    existing.id,
    existing.recordCount,
    session.records,
    matches,
  );
  if (conflict)
    return { change: { outcome: "conflict", existing, added: 0 }, disclosureRefs } as const;
  const added = count - existing.recordCount;
  return {
    change: { outcome: added ? "appended" : "duplicate", existing, added },
    disclosureRefs,
  } as const;
});

type SourceChange = Effect.Success<ReturnType<typeof compareSource>>["change"];

export const save = Effect.fn(function* (
  workspaceId: string,
  session: SourceImport,
  change: SourceChange,
) {
  const { existing, outcome, added } = change;
  if (outcome === "duplicate" || outcome === "conflict")
    return { outcome, source: existing, added };
  const { type } = session;
  const id = existing?.id ?? "src_" + randomUUID();
  const externalId = session.externalId.toLowerCase();
  if (!existing) {
    yield* createSource(workspaceId, id, type, externalId);
  }
  yield* append(id, session, existing?.recordCount ?? 0);
  return { outcome, added, source: { id, type, externalId, recordCount: session.records.length } };
});
