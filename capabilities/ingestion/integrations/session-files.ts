import { constants, open, stat } from "node:fs/promises";
import { sep } from "node:path";
import type { SourceType } from "@friction/sources/core";
import { SessionRefused } from "../core/errors.ts";

export type SessionFile = { path: string; changedAt: Date };

const chunkBytes = 64 * 1024;
// One line can hold a pasted image, so the start of a session can be long.
const headBytes = 16 * 1024 * 1024;
const filesExamined = 5000;

/** The lines at the start of a file, read a chunk at a time. */
async function* headLines(path: string) {
  await using file = await open(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  const chunk = Buffer.alloc(chunkBytes);
  const decoder = new TextDecoder();
  let unfinished: string[] = [];
  for (let position = 0; position < headBytes;) {
    const { bytesRead } = await file.read(chunk, 0, chunkBytes, position);
    if (!bytesRead) break;
    position += bytesRead;
    const text = decoder.decode(chunk.subarray(0, bytesRead), { stream: true });
    if (!text.includes("\n")) {
      unfinished.push(text);
      continue;
    }
    const lines = `${unfinished.join("")}${text}`.split("\n");
    unfinished = [lines.pop() ?? ""];
    yield* lines;
  }
  yield unfinished.join("");
}

/** Where a format says its session started, within the first `lines` of the file. */
type StartDirectory = {
  lines: number;
  read: (line: string) => string | undefined;
};

async function startDirectory(path: string, { lines, read }: StartDirectory) {
  try {
    let seen = 0;
    for await (const line of headLines(path)) {
      const directory = read(line);
      seen++;
      if (directory !== undefined || seen === lines) return directory;
    }
  } catch {
    // The agent can remove or replace a session while its directory is being read.
  }
  return undefined;
}

async function changed(path: string): Promise<SessionFile[]> {
  try {
    return [{ path, changedAt: (await stat(path)).mtime }];
  } catch {
    return [];
  }
}

function isWithin(directory: string, started: string) {
  const below = directory.endsWith(sep) ? directory : `${directory}${sep}`;
  return started === directory || started.startsWith(below);
}

/** Where the session in a transcript started. */
export function directoryIn(jsonl: string, { lines, read }: StartDirectory) {
  for (const line of jsonl.split("\n", lines)) {
    const directory = read(line);
    if (directory !== undefined) return directory;
  }
  return undefined;
}

/** The paths that `list` finds, or none if the agent hasn't kept any sessions yet. */
export async function search(agent: SourceType, list: () => Promise<string[]>) {
  try {
    return await list();
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return [];
    throw new SessionRefused({ reason: { _tag: "Unsearchable", agent } });
  }
}

/**
 * The files that an agent's sessions are in, latest first. `list` returns the files that may hold
 * one. Only the files changed most recently count, so a very old session can be missed.
 */
export async function sessionFiles(agent: SourceType, list: () => Promise<string[]>) {
  const paths = await search(agent, list);
  const files = (await Promise.all(paths.map(changed))).flat();
  files.sort((first, second) => second.changedAt.getTime() - first.changedAt.getTime());
  return files.slice(0, filesExamined);
}

/** Whether a file that was listed can still be read. */
export async function isReadable(path: string) {
  try {
    await using file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    return (await file.stat()).isFile();
  } catch {
    return false;
  }
}

/**
 * Finds the sessions that an agent started in a directory or below it, latest first. Reading stops
 * when the caller has enough.
 */
export async function* sessionsStartedIn(
  agent: SourceType,
  directory: string,
  list: () => Promise<string[]>,
  start: StartDirectory,
) {
  for (const file of await sessionFiles(agent, list)) {
    const started = await startDirectory(file.path, start);
    if (started !== undefined && isWithin(directory, started)) yield file;
  }
}
