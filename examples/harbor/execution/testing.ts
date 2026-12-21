import { readFileSync } from "node:fs";
import { join } from "node:path";
import { vi } from "vite-plus/test";

export const create = {
  type: "tool_use",
  id: "create",
  name: "create_cycle",
  input: { teamId: "platform", name: "Proposed", startDate: "2027-05-17", endDate: "2027-05-28" },
};
export const text = (value: string) => ({ type: "text", text: value });

export function actor(
  ...turns: {
    content: object[];
    stop_reason: string;
    usage?: { input_tokens: number; output_tokens: number };
  }[]
) {
  vi.stubEnv("FRICTION_ANTHROPIC_API_KEY", "test-key");
  const requests: string[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    requests.push(await new Response(init.body).text());
    return Response.json({
      id: "msg_" + requests.length,
      role: "assistant",
      type: "message",
      model: "claude-haiku-4-5-20251001",
      stop_sequence: null,
      usage: { input_tokens: 100, output_tokens: 10 },
      ...turns.shift(),
    });
  });
  return requests;
}

export const stop = (message: string) => ({ content: [text(message)], stop_reason: "end_turn" });
export const calls = (...content: object[]) => ({ content, stop_reason: "tool_use" });
export function saved(dir: string): unknown {
  return JSON.parse(readFileSync(join(dir, "records.json"), "utf8"));
}
