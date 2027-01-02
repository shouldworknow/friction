import type { SourceType } from "@friction/sources/core";
import * as Schema from "effect/Schema";
import { type LineProblem, SessionRefused } from "../../core/errors.ts";
import { parseLosslessJson } from "../../core/json.ts";

class UnreadableLine extends Error {
  readonly problem: LineProblem;
  constructor(problem: LineProblem) {
    super(problem);
    this.problem = problem;
  }
}

export const unreadable = (problem: LineProblem) => new UnreadableLine(problem);

export function atLine<T>(agent: SourceType, line: number, read: () => T) {
  try {
    return read();
  } catch (error) {
    // Decoder failures may contain raw transcript fragments.
    const problem = error instanceof UnreadableLine ? error.problem : "unsupported";
    throw new SessionRefused({ reason: { _tag: "UnreadableLine", agent, line, problem } });
  }
}

const decodeEntry = Schema.decodeUnknownSync(
  Schema.StructWithRest(Schema.Struct({ type: Schema.Trimmed.check(Schema.isNonEmpty()) }), [
    Schema.Record(Schema.String, Schema.Unknown),
  ]),
);

export function parseEntry(text: string) {
  let entry;
  try {
    entry = parseLosslessJson(text);
  } catch {
    throw unreadable("notJson");
  }
  return decodeEntry(entry);
}
export type Entry = ReturnType<typeof parseEntry>;
