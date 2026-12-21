import { findRecord, type AnalysisInput } from "@friction/analysis";
import harborRecords from "./harbor.json" with { type: "json" };

export type HarborInput = AnalysisInput & { comparison?: { change: string; intent: string } };

export const harbor = {
  brief: "Analyze five Runs of one Scenario for the developer of Harbor.",
  goal: "Understand how well Harbor helps agents prepare a cycle plan that a manager can review and decide whether to approve.",
  recordGuide:
    "TASK is the actors' request. TOOLS is the advertised interface. BEFORE and AFTER are independent snapshots shared across identical states. Rn.OPEN and Rn.PLAN are opening and final messages. Rn.Lx-y records one call in Run n at log lines x–y. Its result refers to a shared D record, available to the actor only at that call. Rn.REF answers FOLLOWUP after the task.",
  records: harborRecords,
} satisfies AnalysisInput;

function readRecord(records: AnalysisInput["records"], id: string) {
  const record = findRecord(records, id);
  if (record === undefined) throw new Error(`Missing Record: ${id}`);
  return record;
}

export function evidenceText(records: AnalysisInput["records"], id: string) {
  const record = readRecord(records, id);
  if (typeof record === "string") return record;

  const body = JSON.stringify(record, null, 2);
  if (!record || typeof record !== "object" || !("result" in record)) return body;

  const responseId = record["result"];
  if (typeof responseId !== "string") return body;

  const response = readRecord(records, responseId);
  return body + "\n\n" + JSON.stringify(response, null, 2);
}
