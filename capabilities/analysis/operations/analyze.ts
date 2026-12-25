import { analystPrompt, verificationPrompt } from "./analyst-prompt.ts";
import type { Files } from "../integrations/analyst-process.ts";
import { analysts, type Analyst } from "./analysts.ts";
import type { AnalysisInput } from "../core/analysis.ts";

/** Drafts an Analysis, then has a second session check each Claim against the Records. */
export async function analyze(input: AnalysisInput, analyst: Analyst = analysts.codex) {
  const { records, request } = input;
  const started = performance.now();

  async function session(prompt: string, files: Files) {
    const { candidate, events } = await analyst.run(prompt, files, request.schema);
    return { prompt, events, candidate };
  }

  // Only the checked answer must be valid, so the check can repair a draft that cites an unknown Record.
  const draft = await session(analystPrompt(input), { "records.json": records });
  const { candidate, ...verification } = await session(verificationPrompt(input), {
    "records.json": records,
    "draft.json": draft.candidate,
  });
  const analysis = request.validate(candidate);

  const elapsedMs = Math.round(performance.now() - started);
  return { analysis, origin: analyst.product, trace: { elapsedMs, draft, verification } };
}
