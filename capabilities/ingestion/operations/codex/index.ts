import {
  codexDirectory,
  codexSessions,
  codexSessionsIn,
  readCodexTranscript,
} from "../../integrations/codex-selection.ts";
import type { SessionFormat } from "../session/index.ts";
import { readTranscript } from "./transcript.ts";

export const codex: SessionFormat = {
  type: "codex",
  importerVersion: "2",
  select: readCodexTranscript,
  sessions: codexSessions,
  sessionsIn: codexSessionsIn,
  startedIn: codexDirectory,
  read: readTranscript,
};
