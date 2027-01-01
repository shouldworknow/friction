import { renameSync, writeFileSync } from "node:fs";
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
      records[`${prefix}STARTED_AT`] = new Date().toISOString();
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
