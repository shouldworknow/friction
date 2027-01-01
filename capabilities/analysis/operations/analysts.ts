import type { Analyst } from "../core/analyst-session.ts";
import { analystProducts, type AnalystName } from "../core/analysts.ts";
import { claudeModel, runClaude } from "../integrations/claude.ts";
import { codexModel, runCodex } from "../integrations/codex.ts";

export const analysts = {
  codex: { product: analystProducts.codex, model: codexModel, run: runCodex },
  claude: { product: analystProducts.claude, model: claudeModel, run: runClaude },
} satisfies Record<AnalystName, Analyst>;
