import type { SourceImport, SourceType } from "@friction/sources/core";
import * as Result from "effect/Result";
import { SessionRefused } from "../../core/errors.ts";
import { ScannerError } from "../../integrations/kingfisher.ts";
import type { SessionFile } from "../../integrations/session-files.ts";
import type { TranscriptSelection } from "../../integrations/transcript-file.ts";
import { redactionVersion, type Detect } from "../redaction/index.ts";
import type { CapturedRecord } from "../../core/session/content.ts";
import { maskRecords } from "./redaction.ts";
import {
  captureRecords,
  splitAfterLastComplete,
  type SessionTurn,
} from "../../core/session/turn.ts";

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
  if (!settled.length) throw new SessionRefused({ reason: { _tag: "NoCompletedTurn" } });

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

/** What a developer can do about a failure, if anything. */
function refusal(error: unknown) {
  if (error instanceof SessionRefused) return error;
  if (!(error instanceof ScannerError)) return undefined;
  return new SessionRefused({ reason: { _tag: "ScannerFailed" } });
}

/** Reads sessions, or tells why they can't be read. Any other failure is a defect. */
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
