import { fork } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import type { ImportedSession } from "@friction/analysis";
import { RedactedRecord, recordRef, SourceId } from "@friction/sources/core";
import { runTranscript } from "@friction/harbor/transcripts";
import { Schema } from "effect";

/** The saved Harbor Investigations, each with five Runs of the planning task. */
const files = {
  original: "baseline.json",
  remaining: "changed.json",
  "total-only": "total-only/records.json",
  itemized: "itemized/records.json",
  "project-count": "project-count/records.json",
};
export type Group = keyof typeof files;

const order = Object.keys(files);
export const runNumbers = [1, 2, 3, 4, 5] as const;

const readRecords = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.JsonObject));

export const savedRecords = (group: Group) =>
  readRecords(
    readFileSync(new URL(`../../examples/harbor/records/${files[group]}`, import.meta.url), "utf8"),
  );

// Every import gives a session a new ID. A fixed one keeps saved answers citing the same Records.
const fixedId = (group: Group, run: number) =>
  SourceId.make(
    `src_7d1f3c52-0b64-4e19-9a83-${String(10 * (order.indexOf(group) + 1) + run).padStart(12, "0")}`,
  );

const Imported = Schema.Array(
  Schema.Struct({ records: Schema.Array(Schema.Struct({ record: RedactedRecord })) }),
);

async function importTranscripts(transcripts: readonly string[]) {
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
export async function importRuns(...groups: readonly Group[]) {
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
