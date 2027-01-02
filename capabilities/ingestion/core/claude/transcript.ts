import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { SessionRefused } from "../errors.ts";
import type { StartDirectory } from "../session/directory.ts";
import { atLine, parseEntry, unreadable } from "../session/unreadable.ts";
import { parseEvents } from "./events.ts";
import { advance, finishedTurns, startConversation } from "./turn.ts";

const agent = "claude";

const decodeSession = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ sessionId: Schema.String.check(Schema.isUUID()) })),
);

/** There's no header, and some entries don't name their session, so take the first that does. */
export function claudeSessionId(jsonl: string) {
  for (const line of jsonl.split("\n")) {
    const entry = decodeSession(line);
    if (Option.isSome(entry)) return entry.value.sessionId.toLowerCase();
  }
  return undefined;
}

const decodeDirectory = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ cwd: Schema.String })),
);

// A session opens with entries about its queue and earlier summaries. Its messages say where
// the agent ran.
export const claudeStart: StartDirectory = {
  lines: 100,
  read: (line) => Option.getOrUndefined(decodeDirectory(line))?.cwd,
};

export function parseClaudeTranscript(jsonl: string) {
  const session = claudeSessionId(jsonl);
  if (!session) throw new SessionRefused({ reason: { _tag: "NoSession", agent } });

  const conversation = startConversation();
  for (const [index, text] of jsonl.trimEnd().split("\n").entries()) {
    const line = index + 1;
    atLine(agent, line, () => {
      const entry = parseEntry(text);
      const { sessionId } = entry;
      if (typeof sessionId === "string" && sessionId.toLowerCase() !== session)
        throw unreadable("otherSession");
      for (const event of parseEvents(entry, line)) advance(conversation, event);
    });
  }
  return { session, turns: finishedTurns(conversation) };
}
