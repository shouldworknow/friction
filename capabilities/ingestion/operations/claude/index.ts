import { claudeStart, readTranscript } from "../../core/claude/transcript.ts";
import { directoryIn } from "../../core/session/directory.ts";
import {
  claudeSessions,
  claudeSessionsIn,
  readClaudeTranscript,
} from "../../integrations/claude-selection.ts";
import type { SessionFormat } from "../session/index.ts";

export const claude: SessionFormat = {
  type: "claude",
  importerVersion: "1",
  select: readClaudeTranscript,
  sessions: claudeSessions,
  sessionsIn: claudeSessionsIn,
  startedIn: (jsonl) => directoryIn(jsonl, claudeStart),
  read: readTranscript,
};
