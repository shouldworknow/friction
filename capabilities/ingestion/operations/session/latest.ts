import type { Detect } from "../redaction/index.ts";
import type { SessionFormat } from "./formats.ts";
import { orRefused } from "./index.ts";
import { maskedRequests, summarize } from "./summary.ts";

const offered = 10;
// A directory of sessions that can't be imported shouldn't make the developer wait for all of them.
const read = 30;
const excerptLength = 72;

function excerpt(text: string | null | undefined) {
  if (text == null) return null;
  const characters = Array.from(text.replaceAll(/\s+/g, " ").trim());
  if (characters.length <= excerptLength) return characters.join("");
  return `${characters.slice(0, excerptLength).join("")}…`;
}

async function latest(format: SessionFormat, agentHome: string, directory: string, detect: Detect) {
  const found = [];
  let examined = 0;
  let older = false;
  for await (const file of format.sessionsIn(agentHome, directory)) {
    older = found.length === offered || examined === read;
    if (older) break;
    examined++;
    const summary = await summarize(format, file.path);
    if (summary) found.push({ ...file, ...summary });
  }

  const requests = await maskedRequests(found, detect);
  return {
    sessions: found.map(({ path, changedAt, completedTurns }, index) => ({
      path,
      changedAt: changedAt.toISOString(),
      completedTurns,
      request: excerpt(requests[index]),
    })),
    leftOut: examined - found.length,
    // Another session started here, but the list is full or enough have been read.
    older,
  };
}

/** The latest sessions from a directory that have something to import, for a developer to choose. */
export const latestSessions = (...request: Parameters<typeof latest>) =>
  orRefused(() => latest(...request));
