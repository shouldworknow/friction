import { constants as limits } from "node:buffer";
import { constants, open } from "node:fs/promises";
import { isAbsolute } from "node:path";
import type { SourceType } from "@friction/sources/core";
import * as Schema from "effect/Schema";
import { SessionRefused } from "../core/errors.ts";
import { search } from "./session-files.ts";

/** `agentHome` is the directory where the coding agent keeps its sessions. */
export type TranscriptSelection =
  | { type: "session"; sessionId: string; agentHome: string }
  | { type: "file"; path: string };

async function readRegularFile(agent: SourceType, path: string) {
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
      throw new SessionRefused({ reason: { _tag: "TooLarge", agent } });
    return await file.readFile();
  } catch (error) {
    if (error instanceof SessionRefused) throw error;
    throw new SessionRefused({ reason: { _tag: "UnreadableFile", agent } });
  }
}

export async function readTranscriptFile(agent: SourceType, path: string) {
  const bytes = await readRegularFile(agent, path);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new SessionRefused({ reason: { _tag: "NotUtf8", agent } });
  }
}

export const isUUID = Schema.is(Schema.String.check(Schema.isUUID()));

/** Finds the one file for a session. `list` returns the paths of the files that match its ID. */
export async function findTranscript(
  agent: SourceType,
  sessionId: string,
  list: (id: string) => Promise<string[]>,
) {
  if (!isUUID(sessionId)) throw new SessionRefused({ reason: { _tag: "InvalidSessionId", agent } });
  const paths = await search(agent, () => list(sessionId.toLowerCase()));
  const [path] = paths;
  if (!path) throw new SessionRefused({ reason: { _tag: "NotFound", agent } });
  if (paths.length > 1) throw new SessionRefused({ reason: { _tag: "Ambiguous", agent } });
  return path;
}
