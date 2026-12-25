import { analystPrompt } from "./analyst-prompt.ts";
import { runCodex } from "./codex.ts";
import type { AnalysisInput } from "./core/analysis.ts";

export async function analyze(input: AnalysisInput, run: typeof runCodex = runCodex) {
  const prompt = analystPrompt(input);
  const started = performance.now();

  const { candidate, events } = await run(prompt, input.records, input.request.schema);
  const analysis = input.request.validate(candidate);

  const elapsedMs = Math.round(performance.now() - started);
  return { analysis, trace: { prompt, elapsedMs, events } };
}
