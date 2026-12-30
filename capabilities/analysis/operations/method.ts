import { createHash } from "node:crypto";
import type { AnalysisInput } from "../core/analysis.ts";
import type { AnalysisMethod, AnalystName } from "../core/analysts.ts";
import { sessionsAnalysis, sessionsComparison } from "../core/sessions.ts";
import { analystPrompt, verificationPrompt } from "./analyst-prompt.ts";
import { analysts } from "./analysts.ts";

// Derived, so that nobody has to remember to raise it.
function versionOf(input: AnalysisInput<unknown>) {
  const told = [analystPrompt(input), verificationPrompt(input), input.request.schema];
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
const nothing = { before: [], after: [] };

// Without sessions or anyone's own words, only what Friction always says is left.
const promptVersions = {
  question: versionOf(sessionsAnalysis([])),
  comparison: versionOf(sessionsComparison(nothing, { finding: noFinding, change: "" })),
};

export function analysisMethod(
  analyst: AnalystName,
  kind: keyof typeof promptVersions,
): AnalysisMethod {
  return { model: analysts[analyst].model, promptVersion: promptVersions[kind] };
}
