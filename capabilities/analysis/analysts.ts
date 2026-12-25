import type { Files } from "./analyst-process.ts";
import { runClaude } from "./claude.ts";
import { runCodex } from "./codex.ts";

/** A coding agent that runs the analyst's loop. Friction gives each the same prompt and files. */
export type Analyst = {
  product: string;
  run: (
    prompt: string,
    files: Files,
    schema: object,
  ) => Promise<{ events: unknown[]; candidate: unknown }>;
};

export const analysts = {
  codex: { product: "Codex CLI", run: runCodex },
  claude: { product: "Claude Code", run: runClaude },
} satisfies Record<string, Analyst>;
