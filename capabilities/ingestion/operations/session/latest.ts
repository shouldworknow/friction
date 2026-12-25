import * as Result from "effect/Result";
import { SessionRefused } from "../../core/errors.ts";
import type { Detect } from "../redaction/index.ts";
import { mask, splitAfterLastComplete, type SessionFormat } from "./index.ts";
import type { TurnRecord } from "./turn.ts";

const offered = 10;
// A directory of sessions that can't be imported shouldn't make the developer wait for all of them.
const read = 30;
const excerptLength = 72;

type Request = Extract<TurnRecord, { kind: "request" }>;

/** What a developer needs to recognize a session: how far it got and how it began. */
async function summarize(format: SessionFormat, path: string) {
  try {
    const { turns } = format.read(await format.select({ type: "file", path }));
    const completed = splitAfterLastComplete(turns).settled.filter(
      (turn) => turn.state === "complete",
    );
    if (!completed.length) return undefined;
    const request = completed
      .flatMap((turn) => turn.records)
      .find((record): record is Request => record.kind === "request");
    return { completedTurns: completed.length, request };
  } catch (error) {
    if (error instanceof SessionRefused) return undefined;
    throw error;
  }
}

function excerpt(text: string) {
  const characters = Array.from(text.replaceAll(/\s+/g, " ").trim());
  if (characters.length <= excerptLength) return characters.join("");
  return `${characters.slice(0, excerptLength).join("")}…`;
}

// The requests are masked without the rest of their sessions. A credential that only a later
// Record gives away stays.
async function maskedExcerpts(requests: Request[], detect: Detect) {
  const { records, disclosure } = await mask(requests, detect);
  using _ = disclosure;
  const excerpts = new Map<Request, string>();
  for (const [index, record] of records.entries()) {
    const request = requests[index];
    if (request && record.kind === "request") excerpts.set(request, excerpt(record.text));
  }
  return excerpts;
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

  const requests = found.flatMap(({ request }) => (request ? [request] : []));
  const excerpts = await maskedExcerpts(requests, detect);
  return {
    sessions: found.map(({ path, changedAt, completedTurns, request }) => ({
      path,
      changedAt: changedAt.toISOString(),
      completedTurns,
      request: (request && excerpts.get(request)) ?? null,
    })),
    leftOut: examined - found.length,
    // Another session started here, but the list is full or enough have been read.
    older,
  };
}

type Latest = Awaited<ReturnType<typeof latest>>;

/** The latest sessions from a directory that have something to import, for a developer to choose. */
export async function latestSessions(
  ...request: Parameters<typeof latest>
): Promise<Result.Result<Latest, SessionRefused>> {
  try {
    return Result.succeed(await latest(...request));
  } catch (error) {
    if (error instanceof SessionRefused) return Result.fail(error);
    throw error;
  }
}
