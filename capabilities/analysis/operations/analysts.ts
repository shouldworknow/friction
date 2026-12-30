import type { Files, SessionControl } from "../integrations/analyst-process.ts";
import { analystProducts, type AnalystName } from "../core/analysts.ts";
import { claudeModel, runClaude } from "../integrations/claude.ts";
import { codexModel, runCodex } from "../integrations/codex.ts";

/** A coding agent that runs the analyst's loop. Friction gives each the same prompt and files. */
export type Analyst = {
  product: string;
  model: string;
  run: (
    prompt: string,
    files: Files,
    schema: object,
    control?: SessionControl,
  ) => Promise<{ events: unknown[]; candidate: unknown }>;
};

export const analysts = {
  codex: { product: analystProducts.codex, model: codexModel, run: runCodex },
  claude: { product: analystProducts.claude, model: claudeModel, run: runClaude },
} satisfies Record<AnalystName, Analyst>;
