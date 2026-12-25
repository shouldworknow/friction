import { claudeSessionId } from "../../integrations/claude-selection.ts";
import { SessionRefused } from "../../core/errors.ts";
import { atLine, parseEntry, UnreadableLine } from "../session/unreadable.ts";
import { parseEvents } from "./events.ts";
import { advance, finishedTurns, startConversation } from "./turn.ts";

const agent = "Claude Code";

export function readTranscript(jsonl: string) {
  const session = claudeSessionId(jsonl);
  if (!session)
    throw new SessionRefused({
      message: "No Claude Code session in this file. Check that you chose the right file.",
    });

  const conversation = startConversation();
  for (const [index, text] of jsonl.trimEnd().split("\n").entries()) {
    const line = index + 1;
    atLine(agent, line, () => {
      const entry = parseEntry(text);
      const { sessionId } = entry;
      if (typeof sessionId === "string" && sessionId.toLowerCase() !== session)
        throw new UnreadableLine("otherSession");
      for (const event of parseEvents(entry, line)) advance(conversation, event);
    });
  }
  return { session, turns: finishedTurns(conversation) };
}
