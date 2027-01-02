import { randomUUID } from "node:crypto";
import { titleFrom } from "@friction/sources";
import type { SourceType } from "@friction/sources/core";
import { isReadable, type SessionFile } from "../../integrations/session-files.ts";
import type { CredentialScanner, Detect } from "../redaction/index.ts";
import type { SessionFormat } from "./formats.ts";
import { orRefused } from "./index.ts";
import { maskedRequests, summarize } from "./summary.ts";

const offered = 50;
// How long to read before answering. Everything read is remembered, so the next answer goes further.
const limits = { browsingMs: 2000, searchingMs: 5000 };

export type AgentHomes = Readonly<Record<SourceType, string>>;

type Session = {
  /** Stands for the file, so that nobody can name one that wasn't listed. */
  id: string;
  path: string;
  type: SourceType;
  /** The agent's own ID for the session. */
  session: string;
  directory: string;
  changedAt: string;
  title: string | null;
  recordCount: number;
};
/** What a file held when it was last read. It has no session when there was nothing to import. */
type Reading = { changedAt: number; session?: Session };
type Transcript = SessionFile & { format: SessionFormat };

function matching(search: string) {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return ({ title, directory }: Session) => {
    const text = `${title ?? ""}\n${directory}`.toLowerCase();
    return words.every((word) => text.includes(word));
  };
}

/** What each file held when it was last read, so that it's read again only once it changes. */
function sessionReadings(detect: Detect) {
  const readings = new Map<string, Reading>();
  const isUnread = ({ path, changedAt }: SessionFile) =>
    readings.get(path)?.changedAt !== changedAt.getTime();

  return async (files: readonly Transcript[]) => {
    const found = [];
    for (const { path, changedAt, format } of files.filter(isUnread)) {
      const summary = await summarize(format, path);
      const directory = summary?.directory;
      if (summary && directory !== undefined)
        found.push({ ...summary, directory, path, changedAt });
      else readings.set(path, { changedAt: changedAt.getTime() });
    }

    const requests = await maskedRequests(found, detect);
    for (const [index, summary] of found.entries()) {
      const { path, changedAt, request: _, completedTurns: __, ...session } = summary;
      const id = readings.get(path)?.session?.id ?? randomUUID();
      const title = titleFrom(requests[index] ?? "");
      readings.set(path, {
        changedAt: changedAt.getTime(),
        session: { ...session, id, path, changedAt: changedAt.toISOString(), title },
      });
    }
    return files.flatMap(({ path }) => readings.get(path)?.session ?? []);
  };
}

/** The sessions on this computer, from every agent and directory. */
export function sessionsEverywhere(
  formats: Record<SourceType, SessionFormat>,
  { detect, ready }: Pick<CredentialScanner, "detect" | "ready">,
) {
  const read = sessionReadings(detect);
  const listed = new Map<string, Session>();
  /** Titles masked with their whole session, which hides more than the first request alone does. */
  const reviewedTitles = new Map<string, string>();

  // One conversation can have several files, so don't go by the path.
  const conversation = ({ type, session }: Session) => `${type} ${session}`;
  const withReviewedTitle = (session: Session): Session => ({
    ...session,
    title: reviewedTitles.get(conversation(session)) ?? session.title,
  });

  async function transcripts(homes: AgentHomes) {
    const files = await Promise.all(
      Object.values(formats).map(async (format) =>
        (await format.sessions(homes[format.type])).map((file) => ({ ...file, format })),
      ),
    );
    return files
      .flat()
      .toSorted((first, second) => second.changedAt.getTime() - first.changedAt.getTime());
  }

  async function list(homes: AgentHomes, search: string) {
    // The scanner's first start on a computer can take longer than a whole answer should.
    await ready();
    const matches = matching(search);
    const files = await transcripts(homes);
    const limit = search.trim() ? limits.searchingMs : limits.browsingMs;
    const deadline = performance.now() + limit;

    const found: Session[] = [];
    let examined = 0;
    // Look for one more than fits, to know whether there are others.
    while (examined < files.length && found.length <= offered && performance.now() < deadline) {
      const batch = files.slice(examined, examined + 10);
      found.push(...(await read(batch)).map(withReviewedTitle).filter(matches));
      examined += batch.length;
    }

    const sessions = found.slice(0, offered);
    for (const session of sessions) listed.set(session.id, session);
    const isFull = found.length > offered;
    return { sessions, unfinished: !isFull && examined < files.length, older: isFull };
  }

  /** A session that was listed since the server started, if its file is still there. */
  async function find(id: string) {
    const session = listed.get(id);
    return session && (await isReadable(session.path)) ? session : undefined;
  }

  return {
    list: (homes: AgentHomes, search: string) => orRefused(() => list(homes, search)),
    find,
    keepTitle: (session: Session, title: string) =>
      void reviewedTitles.set(conversation(session), title),
  };
}
