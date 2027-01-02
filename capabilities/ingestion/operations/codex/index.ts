import { codexStart, readTranscript } from "../../core/codex/transcript.ts";
import { directoryIn } from "../../core/session/directory.ts";
import {
  codexSessions,
  codexSessionsIn,
  readCodexTranscript,
} from "../../integrations/codex-selection.ts";
import type { SessionFormat } from "../session/index.ts";

export const codex: SessionFormat = {
  type: "codex",
  importerVersion: "2",
  select: readCodexTranscript,
  sessions: codexSessions,
  sessionsIn: codexSessionsIn,
  startedIn: (jsonl) => directoryIn(jsonl, codexStart),
  read: readTranscript,
};
