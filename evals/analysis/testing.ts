import { assert } from "vite-plus/test";
import type sample from "@friction/harbor/sample.json";
import { evaluationPrompt } from "./review.ts";

export const forecast = { statement: "Eight points of work underway.", evidence: ["R4.PLAN"] };
export const candidate = { findings: [{ title: "Uncertain forecast", claims: [forecast] }] };

export const assessed = { reason: "See the handoff.", evidence: ["R4.PLAN"] };
const missed = { ...assessed, status: "missed", source: null };

export function evaluationId(analysis: unknown) {
  const id = /^Evaluation id: (.+)$/m.exec(evaluationPrompt(analysis))?.[1];
  assert.isDefined(id);
  return id;
}

export function emptyReview(analysis: unknown) {
  return {
    id: evaluationId(analysis),
    ambiguity: missed,
    communication: missed,
    exception: missed,
    commitments: missed,
    retrieval: missed,
    reported: { reads: null, exhaustiveRuns: null, inProgressPoints: null, manualRuns: null },
    accuracy: assessed,
    significance: assessed,
    support: { ...assessed, arithmetic: null, commitments: null },
  };
}

export function claimAt(analysis: typeof sample, finding: number, claim: number) {
  const value = analysis.findings[finding - 1]?.claims[claim - 1];
  assert.isDefined(value, `Missing Claim F${finding}.C${claim}`);
  return value;
}
