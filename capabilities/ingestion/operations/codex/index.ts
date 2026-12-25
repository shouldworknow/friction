import * as Result from "effect/Result";
import type { Detect, DisclosureCheck } from "../redaction/index.ts";
import {
  CodexSelectionError,
  readCodexTranscript,
  type CodexSelection,
} from "../../integrations/codex-selection.ts";
import type { CapturedRecord } from "./content.ts";
import { redactCodexRecords } from "./redaction.ts";
import { CodexSourceError, readTranscript } from "./transcript.ts";
import { inEventOrder, type Action, type Turn } from "./turn.ts";

export async function projectCodexSource(
  jsonl: string,
  detect: Detect,
  disclosure?: DisclosureCheck,
) {
  const { session, turns } = readTranscript(jsonl);
  const { settled, pending } = splitAfterLastComplete(turns);
  if (!settled.length) throw new CodexSourceError("No completed conversation turns to import.");

  const source = await redact(session, captureRecords(settled), detect, disclosure);
  const omitted = settled.filter((turn) => turn.state !== "complete");
  return {
    source,
    completedTurns: settled.length - omitted.length,
    omittedTurns: omitted.map((turn) => turn.number),
    pendingTurns: pending.map((turn) => turn.number),
  };
}

// An unfinished turn can still complete, unless a later one already has.
function splitAfterLastComplete(turns: Turn[]) {
  const end = turns.findLastIndex((turn) => turn.state === "complete") + 1;
  return { settled: turns.slice(0, end), pending: turns.slice(end) };
}

function captureRecords(turns: Turn[]) {
  const records: CapturedRecord[] = [];
  for (const turn of turns) {
    if (turn.state === "complete") appendTurn(records, turn);
    else
      records.push({ kind: "omission", turn: turn.number, line: turn.line, reason: "interrupted" });
  }
  return records;
}

function appendTurn(records: CapturedRecord[], turn: Turn) {
  const positions = new Map<Action, number>();
  for (const record of inEventOrder(turn.records)) {
    if (record.kind === "action") positions.set(record, records.length + 1);
    if (record.kind !== "feedback") {
      records.push(record);
      continue;
    }

    const { action, ...feedback } = record;
    const actionPosition = positions.get(action);
    if (!actionPosition) throw new Error("Missing Action for Codex Feedback.");
    records.push({ ...feedback, actionPosition });
  }
}

async function redact(
  session: string,
  records: CapturedRecord[],
  detect: Detect,
  disclosure?: DisclosureCheck,
) {
  try {
    return await redactCodexRecords(session, records, detect, disclosure);
  } catch {
    throw new CodexSourceError(
      "Credential inspection failed. Check the Kingfisher installation and retry.",
    );
  }
}

async function prepare(selection: CodexSelection, detect: Detect, disclosure: DisclosureCheck) {
  const projected = await projectCodexSource(
    await readCodexTranscript(selection),
    detect,
    disclosure,
  );
  const servers = new Set<string>();
  for (const record of projected.source.records) {
    if (record.kind === "action") servers.add(record.server);
  }
  return { ...projected, servers: [...servers] };
}

type Prepared = Awaited<ReturnType<typeof prepare>>;

// Selection and preparation never open a database. Keep consent and the
// Workspace transaction separate from reading a live, growing transcript.
/** Fails with the reason, in words for the developer, when the session can't be imported. */
export async function prepareCodexImport(
  selection: CodexSelection,
  detect: Detect,
  disclosure: DisclosureCheck,
): Promise<Result.Result<Prepared, string>> {
  try {
    return Result.succeed(await prepare(selection, detect, disclosure));
  } catch (error) {
    if (error instanceof CodexSelectionError || error instanceof CodexSourceError)
      return Result.fail(error.message);
    throw error;
  }
}
