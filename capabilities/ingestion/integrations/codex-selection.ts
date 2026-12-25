import { readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import * as Match from "effect/Match";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import {
  findTranscript,
  isUUID,
  readTranscriptFile,
  SelectionError,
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

const decodeHeader = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      type: Schema.Literal("session_meta"),
      payload: Schema.Struct({ id: Schema.String }),
    }),
  ),
);

function defaultCodexHome() {
  const home = process.env["CODEX_HOME"];
  if (home) return home;
  return join(homedir(), ".codex");
}

async function readTranscript(path: string) {
  if (path.toLowerCase().endsWith(".jsonl.zst"))
    throw new SelectionError("Compressed Codex session. Provide an uncompressed JSONL transcript.");
  return readTranscriptFile("Codex", path);
}

async function readSession(sessionId: string, codexHome: string) {
  const path = await findTranscript("Codex", sessionId, (id) => listRollouts(codexHome, id));
  const transcript = await readTranscript(path);
  const header = decodeHeader(transcript.split("\n", 1)[0]);
  if (Option.isNone(header) || header.value.payload.id.toLowerCase() !== sessionId.toLowerCase())
    throw new SelectionError("Codex transcript metadata does not match the selected session.");
  return transcript;
}

export function readCodexTranscript(
  selection: TranscriptSelection,
  codexHome = defaultCodexHome(),
): Promise<string> {
  return Match.value(selection).pipe(
    Match.discriminatorsExhaustive("type")({
      session: ({ sessionId }) => readSession(sessionId, codexHome),
      file: ({ path }) => readTranscript(path),
    }),
  );
}
