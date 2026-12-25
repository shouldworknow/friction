import { constants, open, stat } from "node:fs/promises";
import { sep } from "node:path";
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

/**
 * Finds the sessions that an agent started in a directory or below it, latest first.
 * `list` returns the files that may hold one. Reading stops when the caller has enough, and
 * after the files changed most recently, so a very old session can be missed.
 */
export async function* sessionsStartedIn(
  agent: string,
  directory: string,
  list: () => Promise<string[]>,
  start: StartDirectory,
) {
  const paths = await list().catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return [];
    throw new SessionRefused({
      message: `Cannot search ${agent} sessions. Provide a session ID or a transcript path.`,
    });
  });
  const files = (await Promise.all(paths.map(changed))).flat();
  files.sort((first, second) => second.changedAt.getTime() - first.changedAt.getTime());

  for (const file of files.slice(0, filesExamined)) {
    const started = await startDirectory(file.path, start);
    if (started !== undefined && isWithin(directory, started)) yield file;
  }
}
