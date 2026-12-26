import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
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

// Claude Code names a project's directory after its path, replacing each character that isn't a
// letter or a digit with "-". Other paths can share the name or begin with it, so the name only
// narrows the search. Without a directory, every project counts.
async function projectFiles(home: string, directory = "") {
  const root = join(home, "projects");
  const name = directory.replaceAll(/[^a-zA-Z0-9]/g, "-");
  const projects = await readdir(root, { withFileTypes: true });
  const files = await Promise.all(
    projects
      .filter((project) => project.isDirectory() && project.name.startsWith(name))
      .map(async ({ name: project }) => {
        // Claude Code can remove a project while the others are being read.
        const entries = await readdir(join(root, project), { withFileTypes: true }).catch(() => []);
        return entries
          .filter((entry) => entry.isFile() && isUUID(entry.name.replace(/\.jsonl$/, "")))
          .map((entry) => join(root, project, entry.name));
      }),
  );
  return files.flat();
}

const decodeDirectory = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ cwd: Schema.String })),
);

// A session opens with entries about its queue and earlier summaries. Its messages say where
// the agent ran.
const startDirectory = {
  lines: 100,
  read: (line: string) => Option.getOrUndefined(decodeDirectory(line))?.cwd,
};

export function claudeSessionsIn(home: string, directory: string) {
  return sessionsStartedIn(agent, directory, () => projectFiles(home, directory), startDirectory);
}

/** The files of every session, whichever directory it started in. */
export function claudeSessions(home: string) {
  return sessionFiles(agent, () => projectFiles(home));
}

export const claudeDirectory = (jsonl: string) => directoryIn(jsonl, startDirectory);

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
