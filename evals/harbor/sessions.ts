import { fork } from "node:child_process";
import { once } from "node:events";
import type { ImportedSession } from "@friction/analysis";
import { RedactedRecord, recordRef, SourceId } from "@friction/sources/core";
import { SavedInvestigation, savedRecords } from "@friction/harbor/saved-runs";
import { runTranscript } from "@friction/harbor/transcripts";
import { Schema } from "effect";

const order = SavedInvestigation.literals;
export const runNumbers = [1, 2, 3, 4, 5] as const;

// Every import gives a session a new ID. A fixed one keeps saved answers citing the same Records.
const fixedId = (group: SavedInvestigation, run: number) =>
  SourceId.make(
    `src_7d1f3c52-0b64-4e19-9a83-${String(10 * (order.indexOf(group) + 1) + run).padStart(12, "0")}`,
  );

const Imported = Schema.Array(
  Schema.Struct({ records: Schema.Array(Schema.Struct({ record: RedactedRecord })) }),
);

/** What Friction saves when a developer imports these transcripts. */
export async function importTranscripts(transcripts: readonly string[]) {
  const application = fork(new URL("../../app/testing/imported-sessions.ts", import.meta.url), {
    execArgv: [],
  });
  const exited = once(application, "exit");
  const reply = once(application, "message");
  application.send(transcripts);
  const message: unknown = (await Promise.race([reply, exited]))[0];
  await exited;
  return Schema.decodeUnknownSync(Imported)(message);
}

/** The saved Runs of these Investigations as Friction imports them, each in order. */
export async function importRuns(...groups: readonly SavedInvestigation[]) {
  const runs = groups.flatMap((group) => {
    const records = savedRecords(group);
    return runNumbers.map((number) => ({
      id: fixedId(group, number),
      transcript: runTranscript(records, number),
    }));
  });
  const imported = await importTranscripts(runs.map(({ transcript }) => transcript));

  return runs.map(({ id }, index): ImportedSession => {
    const records = imported[index]?.records ?? [];
    return {
      id,
      records: records.map(({ record }, position) => ({
        ref: recordRef(id, position + 1),
        record,
      })),
    };
  });
}
