import type { Schema } from "effect";
import { runClaude } from "../integrations/claude.ts";
import { runCodex } from "../integrations/codex.ts";

/** A coding agent that runs the analyst's loop. Friction gives each the same prompt and Records. */
export type Analyst = {
  product: string;
  run: (
    prompt: string,
    records: Schema.JsonObject,
    schema: object,
  ) => Promise<{ events: unknown[]; candidate: unknown }>;
};

export const analysts = {
  codex: { product: "Codex CLI", run: runCodex },
  claude: { product: "Claude Code", run: runClaude },
} satisfies Record<string, Analyst>;
