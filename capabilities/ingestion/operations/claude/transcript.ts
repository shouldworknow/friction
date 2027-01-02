import { claudeSessionId } from "../../integrations/claude-selection.ts";
import { SessionRefused } from "../../core/errors.ts";
import { atLine, parseEntry, unreadable } from "../../core/session/unreadable.ts";
import { parseEvents } from "../../core/claude/events.ts";
import { advance, finishedTurns, startConversation } from "../../core/claude/turn.ts";

const agent = "claude";

export function readTranscript(jsonl: string) {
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
