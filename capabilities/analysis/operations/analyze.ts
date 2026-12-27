import { analystPrompt, verificationPrompt } from "./analyst-prompt.ts";
import type { Files, SessionControl } from "../integrations/analyst-process.ts";
import { analysts, type Analyst } from "./analysts.ts";
import type { AnalysisInput } from "../core/analysis.ts";

/** An answer that isn't an Analysis of the Records the analyst was given. */
export class InvalidAnalysis extends Error {}

function accept<Analysis>(validate: (candidate: unknown) => Analysis, candidate: unknown) {
  try {
    return validate(candidate);
  } catch (error) {
    throw new InvalidAnalysis(error instanceof Error ? error.message : "Invalid Analysis");
  }
}

/** Drafts an Analysis, then has a second session check each Claim against the Records. */
export async function analyze<Analysis>(
  input: AnalysisInput<Analysis>,
  analyst: Analyst = analysts.codex,
  control?: SessionControl,
) {
  const { records, request } = input;
  const evidence = { ...input.context, "records.json": records };
  const started = performance.now();

  async function session(prompt: string, files: Files) {
    const { candidate, events } = await analyst.run(prompt, files, request.schema, control);
    return { prompt, events, candidate };
  }

  // Only the checked answer must be valid, so the check can repair a draft that cites an unknown Record.
  const draft = await session(analystPrompt(input), evidence);
  const { candidate, ...verification } = await session(verificationPrompt(input), {
    ...evidence,
    "draft.json": draft.candidate,
  });
  const analysis = accept(request.validate, candidate);

  const elapsedMs = Math.round(performance.now() - started);
  return { analysis, origin: analyst.product, trace: { elapsedMs, draft, verification } };
}
