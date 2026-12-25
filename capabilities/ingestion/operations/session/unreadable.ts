import * as Schema from "effect/Schema";
import { parseLosslessJson } from "../../core/json.ts";

/** Explains why a session can't be imported, in words for the developer. */
export class SessionError extends Error {}

const explanations = {
  noHeader: () =>
    "A Codex session has to start with a session_meta header. Check that you chose the right file.",
  notJson: (agent) =>
    `The line isn't complete JSON. If ${agent} is still writing this session, try again in a moment.`,
  secondHeader: () => "Another session starts here. Import a file that holds a single session.",
  otherSession: () =>
    "The event belongs to another session. Import a file that holds a single session.",
  turnEnded: () => "The event belongs to a turn that had already ended.",
  emptyTurn: () => "The turn ended without any messages or calls.",
  noResult: () => "The call completed without a result or an error.",
  unsupported: (agent) =>
    `Friction doesn't support the format of this line. It may come from a different version of ${agent}.`,
} satisfies Record<string, (agent: string) => string>;

/** Names a problem with a fixed explanation, so that the explanation can't quote the session. */
export class UnreadableLine extends Error {
  readonly problem: keyof typeof explanations;
  constructor(problem: keyof typeof explanations) {
    super(problem);
    this.problem = problem;
  }
}

export function atLine<T>(agent: string, line: number, read: () => T) {
  try {
    return read();
  } catch (error) {
    // Decoder failures may contain raw transcript fragments.
    const problem = error instanceof UnreadableLine ? error.problem : "unsupported";
    throw new SessionError(
      `Can't read line ${line} of this ${agent} session. ${explanations[problem](agent)}`,
    );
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
    throw new UnreadableLine("notJson");
  }
  return decodeEntry(entry);
}
export type Entry = ReturnType<typeof parseEntry>;
