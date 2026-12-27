import { readdir } from "node:fs/promises";
import { join } from "node:path";
import * as Match from "effect/Match";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { SessionRefused } from "../core/errors.ts";
import { directoryIn, sessionFiles, sessionsStartedIn } from "./session-files.ts";
import {
  findTranscript,
  isUUID,
  readTranscriptFile,
  type TranscriptSelection,
} from "./transcript-file.ts";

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

const decodeHeader = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      type: Schema.Literal("session_meta"),
      payload: Schema.Record(Schema.String, Schema.Unknown),
    }),
  ),
);

// Each field is checked where it's read, because a session without a usable ID still started in
// a directory, and one without a directory can still be imported.
function headerFields(header: string) {
  return Option.getOrUndefined(decodeHeader(header))?.payload ?? {};
}

/** The session that the header on the first line names. */
export function codexSessionId(jsonl: string) {
  const [header = ""] = jsonl.split("\n", 1);
  const { id } = headerFields(header);
  return isUUID(id) ? id.toLowerCase() : undefined;
}

const startDirectory = {
  lines: 1,
  read: (header: string) => {
    const { cwd } = headerFields(header);
    return typeof cwd === "string" ? cwd : undefined;
  },
};

export function codexSessionsIn(home: string, directory: string) {
  return sessionsStartedIn("Codex", directory, () => uncompressedRollouts(home), startDirectory);
}

/** The files of every session, whichever directory it started in. */
export function codexSessions(home: string) {
  return sessionFiles("Codex", () => uncompressedRollouts(home));
}

export const codexDirectory = (jsonl: string) => directoryIn(jsonl, startDirectory);

async function readTranscript(path: string) {
  if (path.toLowerCase().endsWith(".jsonl.zst"))
    throw new SessionRefused({
      message: "Compressed Codex session. Provide an uncompressed JSONL transcript.",
    });
  return readTranscriptFile("Codex", path);
}

async function readSession(sessionId: string, codexHome: string) {
  const path = await findTranscript("Codex", sessionId, (id) => listRollouts(codexHome, id));
  const transcript = await readTranscript(path);
  if (codexSessionId(transcript) !== sessionId.toLowerCase())
    throw new SessionRefused({
      message: "Codex transcript metadata does not match the selected session.",
    });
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
