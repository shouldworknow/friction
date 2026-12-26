import { randomUUID } from "node:crypto";
import { mkdirSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export type Session = {
  /** Where the agent ran. */
  directory: string;
  requests: string[];
  /** The day of December 2026 on which the session last changed, at noon. */
  day: number;
  id?: string;
  /** Something long that the agent wrote before the first request. */
  preamble?: string;
  /** A request that the agent hasn't answered yet. */
  unanswered?: string;
};

function claudeTranscript({ directory, requests, id = randomUUID(), preamble }: Session) {
  const entries = requests.flatMap((content, turn) => [
    { type: "user", promptId: `prompt-${turn}`, cwd: directory, message: { content } },
    {
      type: "assistant",
      message: {
        id: `answer-${turn}`,
        stop_reason: "end_turn",
        content: [{ type: "text", text: "Done" }],
      },
    },
  ]);
  const queued = { type: "queue-operation", operation: "enqueue", content: preamble };
  return {
    file: `projects/${directory.replaceAll(/[^a-zA-Z0-9]/g, "-")}/${id}.jsonl`,
    contents: [queued, ...entries].map((entry) => JSON.stringify({ sessionId: id, ...entry })),
  };
}

const asked = (text: string, turn: number) => ({
  type: "event_msg",
  payload: {
    type: "item_completed",
    turn_id: `turn-${turn}`,
    item: { type: "UserMessage", content: [{ type: "text", text }] },
  },
});

function codexTranscript(session: Session) {
  const { directory, requests, day, id = randomUUID(), preamble, unanswered } = session;
  const events = requests.flatMap((text, turn) => [
    asked(text, turn),
    {
      type: "event_msg",
      payload: { type: "task_complete", turn_id: `turn-${turn}`, last_agent_message: "Done" },
    },
  ]);
  if (unanswered !== undefined) events.push(asked(unanswered, requests.length));
  const payload = { id, cwd: directory, base_instructions: preamble };
  const header = { type: "session_meta", payload };
  return {
    file: `sessions/2026/12/${day}/rollout-2026-12-${day}T09-00-00-${id}.jsonl`,
    contents: [header, ...events].map((entry) => JSON.stringify(entry)),
  };
}

export const agents = {
  claude: { variable: "CLAUDE_CONFIG_DIR", transcript: claudeTranscript, name: "Claude" },
  codex: { variable: "CODEX_HOME", transcript: codexTranscript, name: "Codex" },
};
export type Agent = keyof typeof agents;

/** Writes a session where the agent would, and answers with its path. */
export function keepSession(home: string, agent: Agent, session: Session) {
  const { file, contents } = agents[agent].transcript(session);
  const path = join(home, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents.join("\n"));
  const changed = new Date(Date.UTC(2026, 11, session.day, 12));
  utimesSync(path, changed, changed);
  return path;
}
