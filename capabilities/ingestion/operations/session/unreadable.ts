import * as Schema from "effect/Schema";
import { SessionRefused } from "../../core/errors.ts";
import { parseLosslessJson } from "../../core/json.ts";

type Explain = (agent: string) => string;

class UnreadableLine extends Error {
  readonly explain: Explain;
  constructor(problem: string, explain: Explain) {
    super(problem);
    this.explain = explain;
  }
}

/**
 * Names problems, each with a fixed explanation. What throws one gives only its name, so that the
 * explanation can't quote the session.
 */
export function explained<Problem extends string>(explanations: Record<Problem, Explain>) {
  return (problem: Problem) => new UnreadableLine(problem, explanations[problem]);
}

/** Problems that a session of any agent can have. */
export const unreadable = explained({
  notJson: (agent) =>
    `The line isn't complete JSON. If ${agent} is still writing this session, try again in a moment.`,
  otherSession: () =>
    "The event belongs to another session. Import a file that holds a single session.",
  noResult: () => "The call completed without a result or an error.",
  unsupported: (agent) =>
    `Friction doesn't support the format of this line. It may come from a different version of ${agent}.`,
});

export function atLine<T>(agent: string, line: number, read: () => T) {
  try {
    return read();
  } catch (error) {
    // Decoder failures may contain raw transcript fragments.
    const { explain } = error instanceof UnreadableLine ? error : unreadable("unsupported");
    throw new SessionRefused({
      message: `Can't read line ${line} of this ${agent} session. ${explain(agent)}`,
    });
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
