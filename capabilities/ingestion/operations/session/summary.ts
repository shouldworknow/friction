import type { SourceType } from "@friction/sources/core";
import { SessionRefused } from "../../core/errors.ts";
import {
  captureRecords,
  splitAfterLastComplete,
  type TurnRecord,
} from "../../core/session/turn.ts";
import type { Detect } from "../redaction/index.ts";
import type { SessionFormat } from "./formats.ts";
import { mask } from "./index.ts";

type Request = Extract<TurnRecord, { kind: "request" }>;

type Unmasked = {
  type: SourceType;
  session: string;
  directory: string | undefined;
  completedTurns: number;
  /** How many Records an import would save. */
  recordCount: number;
  request: Request | undefined;
};

/** What tells a session from others, or nothing when it has nothing to import or can't be read. */
export async function summarize(
  format: SessionFormat,
  path: string,
): Promise<Unmasked | undefined> {
  try {
    const jsonl = await format.select({ type: "file", path });
    const { session, turns } = format.read(jsonl);
    const { settled } = splitAfterLastComplete(turns);
    const completed = settled.filter((turn) => turn.state === "complete");
    if (!completed.length) return undefined;
    return {
      type: format.type,
      session,
      directory: format.startedIn(jsonl),
      completedTurns: completed.length,
      recordCount: captureRecords(settled).length,
      request: completed
        .flatMap((turn) => turn.records)
        .find((record): record is Request => record.kind === "request"),
    };
  } catch (error) {
    if (error instanceof SessionRefused) return undefined;
    throw error;
  }
}

/**
 * The first request of each session, masked without the rest of the session. A credential that only
 * a later Record gives away stays.
 */
export async function maskedRequests(summaries: readonly Unmasked[], detect: Detect) {
  const requests = summaries.flatMap(({ request }) => (request ? [request] : []));
  const { records, disclosure } = await mask(requests, detect);
  using _ = disclosure;
  const texts = new Map<Request | undefined, string>();
  for (const [index, record] of records.entries()) {
    const request = requests[index];
    if (request && record.kind === "request") texts.set(request, record.text);
  }
  return summaries.map(({ request }) => texts.get(request) ?? null);
}
