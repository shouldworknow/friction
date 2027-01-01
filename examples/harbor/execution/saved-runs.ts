import { readFileSync } from "node:fs";
import { Schema } from "effect";

/** The saved Investigations, each with five Runs of the planning Scenario, in the order of collection. */
export const SavedInvestigation = Schema.Literals([
  "baseline",
  "changed",
  "total-only",
  "itemized",
  "project-count",
]);
export type SavedInvestigation = typeof SavedInvestigation.Type;

const readRecords = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.JsonObject));

export const savedRecords = (name: SavedInvestigation) =>
  readRecords(readFileSync(new URL(`../records/${name}.json`, import.meta.url), "utf8"));
