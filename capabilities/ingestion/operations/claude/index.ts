import {
  claudeDirectory,
  claudeSessions,
  claudeSessionsIn,
  readClaudeTranscript,
} from "../../integrations/claude-selection.ts";
import type { SessionFormat } from "../session/index.ts";
import { readTranscript } from "./transcript.ts";

export const claude: SessionFormat = {
  type: "claude",
  importerVersion: "1",
  select: readClaudeTranscript,
  sessions: claudeSessions,
  sessionsIn: claudeSessionsIn,
  startedIn: claudeDirectory,
  read: readTranscript,
};
