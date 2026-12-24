import { hash } from "node:crypto";
import { readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Schema } from "effect";
import type { Recorder, Interface, RunInterrupted } from "@friction/execution";
import type { HarborState } from "../server/src/model.ts";

function checkpoint(dir: string, records: Schema.JsonObject) {
  const tmp = join(dir, "records.tmp");
  writeFileSync(tmp, JSON.stringify(records, null, 2));
  renameSync(tmp, join(dir, "records.json"));
}

type Interruption =
  | RunInterrupted["reason"]
  | "provider"
  | "cancelled"
  | "timeout"
  | "infrastructure";

const asJson = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Json));

export function recordRun(dir: string, records: Record<string, Schema.Json>, runNumber: number) {
  const prefix = `R${runNumber}.`;

  function save(id: string, value: unknown) {
    records[prefix + id] = asJson(JSON.stringify(value));
    checkpoint(dir, records);
  }

  let requests = 0;
  const latestRequest = () => `${prefix}REQUEST${requests}`;

  const actor: Recorder = {
    turn: (number, turn) => save(`TURN${number}`, { ...turn, request: latestRequest() }),
    step: (number, step) => save(`STEP${number}`, step),
    handoff: (text) => save("PLAN", text),
    reflection: (reflection) => save("REFLECTION", { ...reflection, request: latestRequest() }),
  };

  return {
    actor,
    request: (settings: Schema.JsonObject) => {
      requests += 1;
      save(`REQUEST${requests}`, settings);
    },
    start(before: HarborState) {
      records[`${prefix}STATUS`] = "running";
      save("BEFORE", before);
    },
    discovered({ instructions, tools }: Interface) {
      save("INTERFACE", { instructions, tools });
    },
    finish(after: HarborState, reflection: string) {
      records[`${prefix}REF`] = reflection;
      records[`${prefix}STATUS`] = "finished";
      save("AFTER", after);
    },
    interrupt(after: HarborState, reason: Interruption) {
      records[`${prefix}INTERRUPTION`] = reason;
      records[`${prefix}STATUS`] = "interrupted";
      save("AFTER", after);
    },
  };
}

// A finished first Run can still be part of an interrupted five-Run Investigation.
export function complete(dir: string, count: 1 | 5) {
  const records = readFileSync(join(dir, "records.json"));
  const summary = { count, sha256: hash("sha256", records) };
  writeFileSync(join(dir, "harbor.json"), JSON.stringify(summary));
}

const readSummary = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      count: Schema.Literals([1, 5]),
      sha256: Schema.String,
    }),
  ),
);
const readRecords = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.JsonObject));

export function loadCompleted(dir: string) {
  try {
    const { count, sha256 } = readSummary(readFileSync(join(dir, "harbor.json"), "utf8"));
    const data = readFileSync(join(dir, "records.json"));
    if (hash("sha256", data) !== sha256) throw new Error("Records changed");

    const records = readRecords(data.toString());
    const statuses = Object.keys(records).filter((id) => /^R\d+\.STATUS$/.test(id));
    const finished = Array.from({ length: count }, (_, i) => records[`R${i + 1}.STATUS`]);
    if (statuses.length === count && finished.every((status) => status === "finished")) {
      return { count, records, sha256 };
    }
  } catch {
    // Parsing errors can contain private Records.
  }
  throw new Error(
    "Choose a completed Harbor Investigation with its original records.json and harbor.json.",
  );
}

export function loadComparisonSources(baselineDir: string, afterDir: string) {
  const baseline = loadCompleted(baselineDir);
  const after = loadCompleted(afterDir);

  const baselineFile = statSync(join(baselineDir, "records.json"));
  const afterFile = statSync(join(afterDir, "records.json"));
  if (baselineFile.dev === afterFile.dev && baselineFile.ino === afterFile.ino) {
    throw new Error("Choose two different Harbor Investigations.");
  }

  return { baseline, after, identicalRecords: baseline.sha256 === after.sha256 };
}
