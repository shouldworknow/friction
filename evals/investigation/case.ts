// What a mechanical check can confirm beside the reviewer: whether an answer states a value and
// cites the sessions that matter. Sessions are positions in the case's transcripts.
type Checklist = {
  facts: readonly { label: string; anyOf: readonly string[] }[];
  sources: readonly { label: string; sessions: readonly number[] }[];
};

export type InvestigationCase = {
  id: string;
  question: string;
  transcripts: readonly string[];
  expectations: readonly string[];
  checklist?: Checklist;
};

export type Call = {
  tool: string;
  args: object;
  reply: string;
  failed?: true;
  interval?: [start: number, end: number];
};

export function resolveChecklist(checklist: Checklist, sourceIds: readonly string[]) {
  const sources = checklist.sources.map(({ label, sessions }) => ({
    label,
    sourceIds: sessions.map((position) => {
      const id = sourceIds[position];
      if (!id) throw new Error(`The checklist names session ${position}, which was not imported.`);
      return id;
    }),
  }));
  return { facts: checklist.facts, sources };
}

type Turn = { request: string; calls: Call[]; answer: string };

export function session(index: number, ...turns: (Turn | "interrupted")[]) {
  const id = `52ddbcd3-a9ad-4fe9-947c-${String(index).padStart(12, "0")}`;
  const lines = [JSON.stringify({ type: "session_meta", payload: { id } })];
  for (const [turnIndex, turn] of turns.entries()) {
    const event = (type: string, fields: object = {}) =>
      lines.push(
        JSON.stringify({
          type: "event_msg",
          payload: { type, turn_id: `turn-${turnIndex}`, ...fields },
        }),
      );
    if (turn === "interrupted") {
      event("turn_aborted");
      continue;
    }
    event("item_completed", {
      item: { type: "UserMessage", content: [{ type: "text", text: turn.request }] },
    });
    const base = Date.UTC(2026, 1, index, 10, turnIndex);
    for (const [i, call] of turn.calls.entries()) {
      const [start, end] = call.interval ?? [1000 * i, 1000 * i + 500];
      event("item_completed", {
        started_at_ms: base + start,
        completed_at_ms: base + end,
        item: {
          type: "McpToolCall",
          server: "tracker",
          tool: call.tool,
          arguments: call.args,
          status: "completed",
          result: { isError: call.failed ?? false, content: [{ type: "text", text: call.reply }] },
        },
      });
    }
    event("task_complete", { last_agent_message: turn.answer });
  }
  return lines.join("\n");
}
