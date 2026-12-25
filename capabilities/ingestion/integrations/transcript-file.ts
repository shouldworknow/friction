import { constants as limits } from "node:buffer";
import { constants, open } from "node:fs/promises";
import { isAbsolute } from "node:path";
import * as Schema from "effect/Schema";

/** `agentHome` is the directory where the coding agent keeps its sessions. */
export type TranscriptSelection =
  | { type: "session"; sessionId: string; agentHome: string }
  | { type: "file"; path: string };

export class SelectionError extends Error {}

async function readRegularFile(agent: string, path: string) {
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
      throw new SelectionError(`This ${agent} transcript is too large to import.`);
    return await file.readFile();
  } catch (error) {
    if (error instanceof SelectionError) throw error;
    throw new SelectionError(
      `Provide an absolute path to a readable, regular ${agent} transcript file.`,
    );
  }
}

export async function readTranscriptFile(agent: string, path: string) {
  const bytes = await readRegularFile(agent, path);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new SelectionError(`Expected a UTF-8 ${agent} transcript.`);
  }
}

export const isUUID = Schema.is(Schema.String.check(Schema.isUUID()));

/** Finds the one file for a session. `list` returns the paths of the files that match its ID. */
export async function findTranscript(
  agent: string,
  sessionId: string,
  list: (id: string) => Promise<string[]>,
) {
  if (!isUUID(sessionId)) throw new SelectionError(`Provide the full ${agent} session UUID.`);
  const paths = await list(sessionId.toLowerCase()).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return [];
    throw new SelectionError(`Cannot search ${agent} sessions. Provide a transcript path.`);
  });
  const [path] = paths;
  if (!path)
    throw new SelectionError(`No matching ${agent} session found. Provide a transcript path.`);
  if (paths.length > 1)
    throw new SelectionError(
      `Multiple matching ${agent} sessions found. Provide a transcript path.`,
    );
  return path;
}
