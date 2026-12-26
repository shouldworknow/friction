import type { SourceImport, SourceType } from "@friction/sources/core";
import * as Result from "effect/Result";
import { SessionRefused } from "../../core/errors.ts";
import { ScannerError } from "../../integrations/kingfisher.ts";
import type { SessionFile } from "../../integrations/session-files.ts";
import type { TranscriptSelection } from "../../integrations/transcript-file.ts";
import { redactionVersion, type Detect } from "../redaction/index.ts";
import type { CapturedRecord } from "./content.ts";
import { maskRecords } from "./redaction.ts";
import type { Action, SessionTurn } from "./turn.ts";

/** How one coding agent stores its sessions. */
export type SessionFormat = {
  type: SourceType;
  importerVersion: string;
  select: (selection: TranscriptSelection) => Promise<string>;
  /** The files of every session, latest first. */
  sessions: (agentHome: string) => Promise<SessionFile[]>;
  /** The files of the sessions that started in a directory or below it, latest first. */
  sessionsIn: (agentHome: string, directory: string) => AsyncIterable<SessionFile>;
  /** The directory that a session started in. */
  startedIn: (jsonl: string) => string | undefined;
  read: (jsonl: string) => { session: string; turns: SessionTurn[] };
};

export async function projectSource(format: SessionFormat, jsonl: string, detect: Detect) {
  const { session, turns } = format.read(jsonl);
  const { settled, pending } = splitAfterLastComplete(turns);
  if (!settled.length)
    throw new SessionRefused({ message: "No completed conversation turns to import." });

  const { records, disclosure } = await mask(captureRecords(settled), detect);
  const [first, ...rest] = records;
  if (!first) throw new Error("Missing Records for a completed turn.");
  const source: SourceImport = {
    type: format.type,
    externalId: session,
    importerVersion: format.importerVersion,
    redactionVersion,
    records: [first, ...rest],
  };
  const omitted = settled.filter((turn) => turn.state !== "complete");
  return {
    source,
    disclosure,
    completedTurns: settled.length - omitted.length,
    omittedTurns: omitted.map((turn) => turn.number),
    pendingTurns: pending.map((turn) => turn.number),
  };
}

// An unfinished turn can still complete, unless a later one already has.
export function splitAfterLastComplete(turns: SessionTurn[]) {
  const end = turns.findLastIndex((turn) => turn.state === "complete") + 1;
  return { settled: turns.slice(0, end), pending: turns.slice(end) };
}

export function captureRecords(turns: SessionTurn[]) {
  const records: CapturedRecord[] = [];
  for (const turn of turns) {
    if (turn.state === "complete") appendTurn(records, turn);
    else
      records.push({ kind: "omission", turn: turn.number, line: turn.line, reason: "interrupted" });
  }
  return records;
}

function appendTurn(records: CapturedRecord[], turn: SessionTurn) {
  const positions = new Map<Action, number>();
  for (const record of turn.records) {
    if (record.kind === "action") positions.set(record, records.length + 1);
    if (record.kind !== "feedback") {
      records.push(record);
      continue;
    }

    const { action, ...feedback } = record;
    const actionPosition = positions.get(action);
    if (!actionPosition) throw new Error("Missing Action for Feedback.");
    records.push({ ...feedback, actionPosition });
  }
}

export async function mask(records: CapturedRecord[], detect: Detect) {
  try {
    return await maskRecords(records, detect);
  } catch (error) {
    throw refusal(error) ?? error;
  }
}

// Selection and preparation never open a database. Keep consent and the
// Workspace transaction separate from reading a live, growing transcript.
async function prepare(format: SessionFormat, selection: TranscriptSelection, detect: Detect) {
  const projected = await projectSource(format, await format.select(selection), detect);
  const servers = new Set<string>();
  for (const record of projected.source.records) {
    if (record.kind === "action") servers.add(record.server);
  }
  return { ...projected, servers: [...servers] };
}

/** Reads sessions, or tells why they can't be read. Any other failure is a defect. */
/** What a developer can do about a failure, if anything. */
function refusal(error: unknown) {
  if (error instanceof SessionRefused) return error;
  if (!(error instanceof ScannerError)) return undefined;
  return new SessionRefused({
    message: "Credential inspection failed. Check the Kingfisher installation and retry.",
  });
}

export async function orRefused<A>(
  read: () => Promise<A>,
): Promise<Result.Result<A, SessionRefused>> {
  try {
    return Result.succeed(await read());
  } catch (error) {
    const refused = refusal(error);
    if (refused) return Result.fail(refused);
    throw error;
  }
}

export const prepareImport = (...request: Parameters<typeof prepare>) =>
  orRefused(() => prepare(...request));
