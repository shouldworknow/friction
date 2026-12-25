export type Call = {
  tool: string;
  args: object;
  reply: string;
  failed?: boolean;
  interval?: [startMs: number, endMs: number];
};

type Turn = { request: string; calls: Call[]; answer: string } | "interrupted";

export function codexTranscript(sessionNumber: number, ...turns: Turn[]) {
  const id = `52ddbcd3-a9ad-4fe9-947c-${String(sessionNumber).padStart(12, "0")}`;
  const events = turns.flatMap((turn, index) =>
    turnEvents(turn, `turn-${index}`, Date.UTC(2026, 1, sessionNumber, 10, index)),
  );
  return [{ type: "session_meta", payload: { id } }, ...events]
    .map((event) => JSON.stringify(event))
    .join("\n");
}

function turnEvents(turn: Turn, turnId: string, startedAt: number) {
  const event = (type: string, fields: object = {}) => ({
    type: "event_msg",
    payload: { type, turn_id: turnId, ...fields },
  });
  if (turn === "interrupted") return [event("turn_aborted")];

  const calls = turn.calls.map((call, index) => {
    const [start, end] = call.interval ?? [1000 * index, 1000 * index + 500];
    return event("item_completed", {
      started_at_ms: startedAt + start,
      completed_at_ms: startedAt + end,
      item: toolCall(call),
    });
  });
  return [
    event("item_completed", { item: { type: "UserMessage", content: text(turn.request) } }),
    ...calls,
    event("task_complete", { last_agent_message: turn.answer }),
  ];
}

function toolCall({ tool, args, reply, failed = false }: Call) {
  return {
    type: "McpToolCall",
    server: "tracker",
    tool,
    arguments: args,
    status: "completed",
    result: { isError: failed, content: text(reply) },
  };
}

const text = (value: string) => [{ type: "text", text: value }];
