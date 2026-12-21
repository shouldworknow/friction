import { hash } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Schema } from "effect";

export function checkpoint(dir: string, records: Schema.JsonObject) {
  const tmp = join(dir, "records.tmp");
  writeFileSync(tmp, JSON.stringify(records, null, 2));
  renameSync(tmp, join(dir, "records.json"));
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
      return { count, records };
    }
  } catch {
    // Parsing errors can contain private Records.
  }
  throw new Error(
    "Choose a completed Harbor Investigation with its original records.json and harbor.json.",
  );
}
