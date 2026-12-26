import type { Files, SessionControl } from "../integrations/analyst-process.ts";
import { analystProducts, type AnalystName } from "../core/analysts.ts";
import { runClaude } from "../integrations/claude.ts";
import { runCodex } from "../integrations/codex.ts";

/** A coding agent that runs the analyst's loop. Friction gives each the same prompt and files. */
export type Analyst = {
  product: string;
  run: (
    prompt: string,
    files: Files,
    schema: object,
    control?: SessionControl,
  ) => Promise<{ events: unknown[]; candidate: unknown }>;
};

export const analysts = {
  codex: { product: analystProducts.codex, run: runCodex },
  claude: { product: analystProducts.claude, run: runClaude },
} satisfies Record<AnalystName, Analyst>;
