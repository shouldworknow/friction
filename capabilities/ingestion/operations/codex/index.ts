import { codexSessionsIn, readCodexTranscript } from "../../integrations/codex-selection.ts";
import type { SessionFormat } from "../session/index.ts";
import { readTranscript } from "./transcript.ts";

export const codex: SessionFormat = {
  type: "codex",
  importerVersion: "2",
  select: readCodexTranscript,
  sessionsIn: codexSessionsIn,
  read: readTranscript,
};
