import { createHash } from "node:crypto";
import { SourceId } from "@friction/sources/core";
import type { AnalysisInput } from "../core/analysis.ts";
import type { AnalysisMethod, AnalystName } from "../core/analysts.ts";
import { sessionsAnalysis, sessionsComparison } from "../core/sessions.ts";
import { analystPrompt, verificationPrompt } from "./analyst-prompt.ts";
import { analysts } from "./analysts.ts";

// Derived, so that nobody has to remember to raise it.
function versionOf(...inputs: AnalysisInput<unknown>[]) {
  const told = inputs.map((input) => [
    analystPrompt(input),
    verificationPrompt(input),
    input.request.schema,
  ]);
  return createHash("sha256").update(JSON.stringify(told)).digest("hex").slice(0, 16);
}

const noFinding = {
  title: "",
  summary: "",
  whatHappened: [],
  exceptions: [],
  whyItMatters: "",
  whatMightHelp: null,
};
const emptySession = { id: SourceId.make("src_00000000-0000-0000-0000-000000000000"), records: [] };
const nothing = { before: [], after: [] };

// Without Records or anyone's own words, only what Friction says is left. It speaks of one session
// in other words than of several.
const promptVersions = {
  question: versionOf(sessionsAnalysis([emptySession]), sessionsAnalysis([])),
  comparison: versionOf(sessionsComparison(nothing, { finding: noFinding, change: "" })),
};

export function analysisMethod(
  analyst: AnalystName,
  kind: keyof typeof promptVersions,
): AnalysisMethod {
  return { model: analysts[analyst].model, promptVersion: promptVersions[kind] };
}
