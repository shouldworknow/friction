import { constants as limits } from "node:buffer";
import { constants, open, readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import * as Match from "effect/Match";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

export type CodexSelection =
  | { type: "session"; sessionId: string }
  | { type: "file"; path: string };

export class CodexSelectionError extends Error {}

async function readTranscriptFile(path: string) {
  try {
    if (!isAbsolute(path)) throw new Error();
    await using file = await open(
      path,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    const details = await file.stat();
    if (!details.isFile()) throw new Error();
    // Node can't hold a longer transcript as one string.
    if (details.size > limits.MAX_STRING_LENGTH)
      throw new CodexSelectionError("This Codex transcript is too large to import.");
    return await file.readFile();
  } catch (error) {
    if (error instanceof CodexSelectionError) throw error;
    throw new CodexSelectionError(
      "Provide an absolute path to a readable, regular Codex transcript file.",
    );
  }
}

const isUUID = Schema.is(Schema.String.check(Schema.isUUID()));

function matchesSession(filename: string, sessionId: string) {
  // A revert keeps the conversation ID and adds a distinct rollout ID.
  if (!filename.startsWith("rollout-")) return false;
  const suffix = /-([\da-f-]{36})(?:_([\da-f-]{36}))?\.jsonl(?:\.zst)?$/i.exec(filename);
  return suffix?.[1]?.toLowerCase() === sessionId && (!suffix[2] || isUUID(suffix[2]));
}

async function rolloutPath(sessionId: string, home: string) {
  if (!isUUID(sessionId)) throw new CodexSelectionError("Provide the full Codex session UUID.");
  const entries = await readdir(join(home, "sessions"), {
    recursive: true,
    withFileTypes: true,
  }).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return [];
    throw new CodexSelectionError("Cannot search Codex sessions. Provide a transcript path.");
  });
  const id = sessionId.toLowerCase();
  const matches = entries.filter((entry) => entry.isFile() && matchesSession(entry.name, id));
  const [match] = matches;
  if (!match)
    throw new CodexSelectionError("No matching Codex session found. Provide a transcript path.");
  if (matches.length > 1)
    throw new CodexSelectionError(
      "Multiple matching Codex sessions found. Provide a transcript path.",
    );
  return join(match.parentPath, match.name);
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
    throw new CodexSelectionError(
      "Compressed Codex session. Provide an uncompressed JSONL transcript.",
    );
  const bytes = await readTranscriptFile(path);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new CodexSelectionError("Expected a UTF-8 Codex transcript.");
  }
}

async function readSession(sessionId: string, codexHome: string) {
  const transcript = await readTranscript(await rolloutPath(sessionId, codexHome));
  const header = decodeHeader(transcript.split("\n", 1)[0]);
  if (Option.isNone(header) || header.value.payload.id.toLowerCase() !== sessionId.toLowerCase())
    throw new CodexSelectionError("Codex transcript metadata does not match the selected session.");
  return transcript;
}

export function readCodexTranscript(
  selection: CodexSelection,
  codexHome = defaultCodexHome(),
): Promise<string> {
  return Match.value(selection).pipe(
    Match.discriminatorsExhaustive("type")({
      session: ({ sessionId }) => readSession(sessionId, codexHome),
      file: ({ path }) => readTranscript(path),
    }),
  );
}
