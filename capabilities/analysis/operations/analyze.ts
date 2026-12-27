import { analystPrompt, verificationPrompt } from "./analyst-prompt.ts";
import type { Files, SessionControl } from "../integrations/analyst-process.ts";
import { analysts, type Analyst } from "./analysts.ts";
import type { AnalysisInput } from "../core/analysis.ts";
import type { AnalysisPhase } from "../core/analysts.ts";

/** An answer that isn't an Analysis of the Records the analyst was given. */
export class InvalidAnalysis extends Error {}

function accept<Analysis>(validate: (candidate: unknown) => Analysis, candidate: unknown) {
  try {
    return validate(candidate);
  } catch (error) {
    throw new InvalidAnalysis(error instanceof Error ? error.message : "Invalid Analysis");
  }
}

type AnalysisControl = Omit<SessionControl, "onStart"> & {
  /** Hears which phase begins, once the analyst has started with its prompt. */
  readonly onPhase?: ((phase: AnalysisPhase) => void) | undefined;
};

/** Drafts an Analysis, then has a second session check each Claim against the Records. */
export async function analyze<Analysis>(
  input: AnalysisInput<Analysis>,
  analyst: Analyst = analysts.codex,
  { onPhase, ...control }: AnalysisControl = {},
) {
  const { records, request } = input;
  const evidence = { ...input.context, "records.json": records };
  const started = performance.now();

  async function session(phase: AnalysisPhase, prompt: string, files: Files) {
    const { candidate, events } = await analyst.run(prompt, files, request.schema, {
      ...control,
      onStart: () => onPhase?.(phase),
    });
    return { prompt, events, candidate };
  }

  // Only the checked answer must be valid, so the check can repair a draft that cites an unknown Record.
  const draft = await session("drafting", analystPrompt(input), evidence);
  const { candidate, ...verification } = await session("checking", verificationPrompt(input), {
    ...evidence,
    "draft.json": draft.candidate,
  });
  const analysis = accept(request.validate, candidate);

  const elapsedMs = Math.round(performance.now() - started);
  return { analysis, origin: analyst.product, trace: { elapsedMs, draft, verification } };
}
