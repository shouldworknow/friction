import { join } from "node:path";
import { cases } from "../cases/cases.ts";
import { packet } from "./packet.ts";
import { readCase, readRepeats, readTrialGroup, saveResult } from "../results.ts";

export function prepare(dir: string, caseId: string) {
  if (!cases.some(({ id }) => id === caseId)) throw new Error("Unknown case.");
  const groups = Array.from({ length: readRepeats(dir) }, (_, index) =>
    readTrialGroup(dir, caseId, index + 1),
  );
  const { blind, key, timeouts } = packet(readCase(dir, caseId), groups);
  saveResult(dir, `${caseId}-key`, { id: blind.id, key, timeouts });
  saveResult(dir, `${caseId}-blind`, blind);
  return key;
}

if (import.meta.main) {
  const [dir, caseId] = process.argv.slice(2);
  if (!dir || !caseId) {
    throw new Error("Usage: node evals/investigation/review/review.ts <run-directory> <case>");
  }
  prepare(dir, caseId);
  console.log(join(dir, `${caseId}-blind.json`));
}
