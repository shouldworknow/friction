export const sessionId = "0ea2a176-c725-43fc-9d79-eab51264b182";
export const header = { type: "session_meta", payload: { id: sessionId } };

/** Writes a session as Codex does. The header is on line 1, so events start on line 2. */
export function transcript(...events: unknown[]) {
  return [header, ...events].map((entry) => JSON.stringify(entry)).join("\n") + "\n";
}

export function event(turn: string, type: string, fields: Record<string, unknown> = {}) {
  return {
    type: "event_msg",
    payload: { type, turn_id: turn, thread_id: sessionId, ...fields },
  };
}

export function item(
  turn: string,
  value: unknown,
  { started, completed }: { started?: number; completed?: number } = {},
) {
  return event(turn, "item_completed", {
    item: value,
    started_at_ms: started,
    completed_at_ms: completed,
  });
}

export function request(turn: string, text: string) {
  return item(turn, { type: "UserMessage", content: [{ type: "text", text }] });
}

export function message(turn: string, text: string, phase?: "commentary" | "final_answer") {
  return item(turn, { type: "AgentMessage", content: [{ type: "Text", text }], phase });
}

export function finish(turn: string, answer: string | null) {
  return event(turn, "task_complete", { last_agent_message: answer });
}

export function abort(turn: string) {
  return event(turn, "turn_aborted", { reason: "interrupted" });
}

export function call(tool: string, result: unknown) {
  return {
    type: "McpToolCall",
    id: tool,
    server: "harbor",
    tool,
    arguments: { query: "cycle" },
    status: "completed",
    result,
  };
}

export const found = { content: [{ type: "text", text: "Found it" }] };
