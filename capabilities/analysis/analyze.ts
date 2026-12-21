import { analystPrompt } from "./analyst-prompt.ts";
import { runCodex } from "./codex.ts";
import { type AnalysisInput, validateAnalysis } from "./core/analysis.ts";

export async function analyze(input: AnalysisInput) {
  const prompt = analystPrompt(input);
  const started = performance.now();

  const { candidate, events } = await runCodex(prompt, input);
  const analysis = validateAnalysis(candidate, input.records, input.assessmentSources);

  const elapsedMs = Math.round(performance.now() - started);
  return { analysis, trace: { prompt, elapsedMs, events } };
}
