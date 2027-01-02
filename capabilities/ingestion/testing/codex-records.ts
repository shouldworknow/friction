import type { Detect } from "../operations/redaction/index.ts";
import { formats } from "../operations/session/formats.ts";
import { projectSource } from "../operations/session/index.ts";
import { finish, request, transcript } from "./codex-session.ts";

const findNothing: Detect = async () => [];

export function readSession(jsonl: string, detect = findNothing) {
  return projectSource(formats.codex, jsonl, detect);
}

export async function readRecords(...events: unknown[]) {
  const { source } = await readSession(transcript(...events));
  return source.records;
}

/** Reads events that happen between a request and its answer, without the Records of those two. */
export async function readDuringTurn(...events: unknown[]) {
  const records = await readRecords(request("a", "Find it"), ...events, finish("a", "Done"));
  return records.slice(1, -1);
}
