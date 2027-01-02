import type { SourceType } from "@friction/sources/core";
import { claudeStart, parseClaudeTranscript } from "../../core/claude/transcript.ts";
import { codexStart, parseCodexTranscript } from "../../core/codex/transcript.ts";
import { directoryIn } from "../../core/session/directory.ts";
import type { SessionTurn } from "../../core/session/turn.ts";
import {
  claudeSessions,
  claudeSessionsIn,
  readClaudeTranscript,
} from "../../integrations/claude-selection.ts";
import {
  codexSessions,
  codexSessionsIn,
  readCodexTranscript,
} from "../../integrations/codex-selection.ts";
import type { SessionFile } from "../../integrations/session-files.ts";
import type { TranscriptSelection } from "../../integrations/transcript-file.ts";

/** How one coding agent stores its sessions. */
export type SessionFormat = {
  type: SourceType;
  importerVersion: string;
  select: (selection: TranscriptSelection) => Promise<string>;
  /** The files of every session, latest first. */
  sessions: (agentHome: string) => Promise<SessionFile[]>;
  /** The files of the sessions that started in a directory or below it, latest first. */
  sessionsIn: (agentHome: string, directory: string) => AsyncIterable<SessionFile>;
  /** The directory that a session started in. */
  startedIn: (jsonl: string) => string | undefined;
  read: (jsonl: string) => { session: string; turns: SessionTurn[] };
};

const codex: SessionFormat = {
  type: "codex",
  importerVersion: "2",
  select: readCodexTranscript,
  sessions: codexSessions,
  sessionsIn: codexSessionsIn,
  startedIn: (jsonl) => directoryIn(jsonl, codexStart),
  read: parseCodexTranscript,
};

const claude: SessionFormat = {
  type: "claude",
  importerVersion: "1",
  select: readClaudeTranscript,
  sessions: claudeSessions,
  sessionsIn: claudeSessionsIn,
  startedIn: (jsonl) => directoryIn(jsonl, claudeStart),
  read: parseClaudeTranscript,
};

export const formats: Record<SourceType, SessionFormat> = { codex, claude };
