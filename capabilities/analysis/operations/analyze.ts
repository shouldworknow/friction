import { analystPrompt } from "./analyst-prompt.ts";
import { analysts, type Analyst } from "./analysts.ts";
import type { AnalysisInput } from "../core/analysis.ts";

export async function analyze(input: AnalysisInput, analyst: Analyst = analysts.codex) {
  const prompt = analystPrompt(input);
  const started = performance.now();

  const { candidate, events } = await analyst.run(prompt, input.records, input.request.schema);
  const analysis = input.request.validate(candidate);

  const elapsedMs = Math.round(performance.now() - started);
  return { analysis, source: analyst.product, trace: { prompt, elapsedMs, events } };
}
