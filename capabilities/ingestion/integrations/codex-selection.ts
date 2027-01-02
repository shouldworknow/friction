import { readdir } from "node:fs/promises";
import { join } from "node:path";
import * as Match from "effect/Match";
import { codexSessionId, codexStart } from "../core/codex/transcript.ts";
import { SessionRefused } from "../core/errors.ts";
import { sessionFiles, sessionsStartedIn } from "./session-files.ts";
import {
  findTranscript,
  isUUID,
  readTranscriptFile,
  type TranscriptSelection,
} from "./transcript-file.ts";

const agent = "codex";

function matchesSession(filename: string, sessionId: string) {
  // A revert keeps the conversation ID and adds a distinct rollout ID.
  if (!filename.startsWith("rollout-")) return false;
  const suffix = /-([\da-f-]{36})(?:_([\da-f-]{36}))?\.jsonl(?:\.zst)?$/i.exec(filename);
  return suffix?.[1]?.toLowerCase() === sessionId && (!suffix[2] || isUUID(suffix[2]));
}

async function listRollouts(home: string, id: string) {
  const entries = await readdir(join(home, "sessions"), { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && matchesSession(entry.name, id))
    .map((entry) => join(entry.parentPath, entry.name));
}

async function uncompressedRollouts(home: string) {
  const entries = await readdir(join(home, "sessions"), { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && /^rollout-.*\.jsonl$/i.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));
}

export function codexSessionsIn(home: string, directory: string) {
  return sessionsStartedIn(agent, directory, () => uncompressedRollouts(home), codexStart);
}

/** The files of every session, whichever directory it started in. */
export function codexSessions(home: string) {
  return sessionFiles(agent, () => uncompressedRollouts(home));
}

async function readTranscript(path: string) {
  if (path.toLowerCase().endsWith(".jsonl.zst"))
    throw new SessionRefused({ reason: { _tag: "Compressed", agent } });
  return readTranscriptFile(agent, path);
}

async function readSession(sessionId: string, codexHome: string) {
  const path = await findTranscript(agent, sessionId, (id) => listRollouts(codexHome, id));
  const transcript = await readTranscript(path);
  if (codexSessionId(transcript) !== sessionId.toLowerCase())
    throw new SessionRefused({ reason: { _tag: "OtherSession", agent } });
  return transcript;
}

export function readCodexTranscript(selection: TranscriptSelection): Promise<string> {
  return Match.value(selection).pipe(
    Match.discriminatorsExhaustive("type")({
      session: ({ sessionId, agentHome }) => readSession(sessionId, agentHome),
      file: ({ path }) => readTranscript(path),
    }),
  );
}
