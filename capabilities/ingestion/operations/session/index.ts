import type { SourceImport, SourceType } from "@friction/sources/core";
import * as Result from "effect/Result";
import { ScannerError } from "../../integrations/kingfisher.ts";
import { SelectionError, type TranscriptSelection } from "../../integrations/transcript-file.ts";
import { redactionVersion, type Detect, type DisclosureCheck } from "../redaction/index.ts";
import type { CapturedRecord } from "./content.ts";
import { maskRecords } from "./redaction.ts";
import type { Action, SessionTurn } from "./turn.ts";
import { SessionError } from "./unreadable.ts";

/** How one coding agent stores its sessions. */
export type SessionFormat = {
  type: SourceType;
  importerVersion: string;
  select: (selection: TranscriptSelection) => Promise<string>;
  read: (jsonl: string) => { session: string; turns: SessionTurn[] };
};

export async function projectSource(
  format: SessionFormat,
  jsonl: string,
  detect: Detect,
  disclosure?: DisclosureCheck,
) {
  const { session, turns } = format.read(jsonl);
  const { settled, pending } = splitAfterLastComplete(turns);
  if (!settled.length) throw new SessionError("No completed conversation turns to import.");

  const [first, ...rest] = await mask(captureRecords(settled), detect, disclosure);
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
    completedTurns: settled.length - omitted.length,
    omittedTurns: omitted.map((turn) => turn.number),
    pendingTurns: pending.map((turn) => turn.number),
  };
}

// An unfinished turn can still complete, unless a later one already has.
function splitAfterLastComplete(turns: SessionTurn[]) {
  const end = turns.findLastIndex((turn) => turn.state === "complete") + 1;
  return { settled: turns.slice(0, end), pending: turns.slice(end) };
}

function captureRecords(turns: SessionTurn[]) {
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

async function mask(records: CapturedRecord[], detect: Detect, disclosure?: DisclosureCheck) {
  try {
    return await maskRecords(records, detect, disclosure);
  } catch (error) {
    if (!(error instanceof ScannerError)) throw error;
    throw new SessionError(
      "Credential inspection failed. Check the Kingfisher installation and retry.",
    );
  }
}

// Selection and preparation never open a database. Keep consent and the
// Workspace transaction separate from reading a live, growing transcript.
async function prepare(
  format: SessionFormat,
  selection: TranscriptSelection,
  detect: Detect,
  disclosure: DisclosureCheck,
) {
  const projected = await projectSource(format, await format.select(selection), detect, disclosure);
  const servers = new Set<string>();
  for (const record of projected.source.records) {
    if (record.kind === "action") servers.add(record.server);
  }
  return { ...projected, servers: [...servers] };
}

type Prepared = Awaited<ReturnType<typeof prepare>>;

/** Fails with the reason, in words for the developer, when the session can't be imported. */
export async function prepareImport(
  ...request: Parameters<typeof prepare>
): Promise<Result.Result<Prepared, string>> {
  try {
    return Result.succeed(await prepare(...request));
  } catch (error) {
    if (error instanceof SelectionError || error instanceof SessionError)
      return Result.fail(error.message);
    throw error;
  }
}
