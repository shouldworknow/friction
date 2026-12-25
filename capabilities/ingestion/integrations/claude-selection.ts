import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { SessionRefused } from "../core/errors.ts";
import { findTranscript, readTranscriptFile, type TranscriptSelection } from "./transcript-file.ts";

const agent = "Claude Code";

// Claude Code keeps a directory per project. Subagents have their own files deeper inside it.
async function listSessions(home: string, id: string) {
  const root = join(home, "projects");
  const projects = await readdir(root);
  return projects.map((project) => join(root, project, `${id}.jsonl`)).filter(existsSync);
}

const decodeSession = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ sessionId: Schema.String.check(Schema.isUUID()) })),
);

/** There's no header, and some entries don't name their session, so take the first that does. */
export function claudeSessionId(jsonl: string) {
  for (const line of jsonl.split("\n")) {
    const entry = decodeSession(line);
    if (Option.isSome(entry)) return entry.value.sessionId.toLowerCase();
  }
  return undefined;
}

export async function readClaudeTranscript(selection: TranscriptSelection) {
  if (selection.type === "file") return readTranscriptFile(agent, selection.path);

  const { sessionId, agentHome } = selection;
  const path = await findTranscript(agent, sessionId, (id) => listSessions(agentHome, id));
  const transcript = await readTranscriptFile(agent, path);
  if (claudeSessionId(transcript) !== sessionId.toLowerCase())
    throw new SessionRefused({
      message: "Claude Code transcript metadata does not match the selected session.",
    });
  return transcript;
}
