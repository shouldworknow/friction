import { expect, test } from "vite-plus/test";
import { projectCodexSource } from "../operations/codex/index.ts";

const id = "0ea2a176-c725-43fc-9d79-eab51264b182";
const otherSession = "0ea2a176-c725-43fc-9d79-eab51264b183";
const header = { type: "session_meta", payload: { id } };

function event(type: string, fields: Record<string, unknown> = {}) {
  return { type: "event_msg", payload: { type, turn_id: "one", ...fields } };
}
const item = (value: unknown) => event("item_completed", { item: value });
const request = (content: unknown) => item({ type: "UserMessage", content });
const call = (result: unknown) =>
  item({
    type: "McpToolCall",
    server: "harbor",
    tool: "private-tool",
    arguments: {},
    status: "completed",
    result,
  });
const finish = event("task_complete", { last_agent_message: "private-answer" });
const said = request([{ type: "text", text: "private-request" }]);

const lines = (...entries: unknown[]) => entries.map((entry) => JSON.stringify(entry)).join("\n");

async function refusal(jsonl: string) {
  return projectCodexSource(jsonl, async () => []).then(
    () => "The session was read.",
    (error: unknown) => (error instanceof Error ? error.message : "Unknown failure"),
  );
}

test.for([
  { problem: "no header", jsonl: lines(said), line: 1, reason: /start with a session_meta header/ },
  {
    problem: "an unfinished line",
    jsonl: lines(header, said) + '\n{"private-cut',
    line: 3,
    reason: /isn't complete JSON.*try again/,
  },
  {
    problem: "a second header",
    jsonl: lines(header, header),
    line: 2,
    reason: /Another session starts here/,
  },
  {
    problem: "an event from another session",
    jsonl: lines(header, event("task_started", { thread_id: otherSession })),
    line: 2,
    reason: /belongs to another session/,
  },
  {
    problem: "an event after its turn ended",
    jsonl: lines(header, said, finish, said),
    line: 4,
    reason: /turn that had already ended/,
  },
  {
    problem: "a turn without a conversation",
    jsonl: lines(header, finish),
    line: 2,
    reason: /without any messages or calls/,
  },
  {
    problem: "a call without a result",
    jsonl: lines(header, call(null)),
    line: 2,
    reason: /without a result or an error/,
  },
  {
    problem: "a result with only metadata",
    jsonl: lines(header, call({ _meta: { token: "private-token" } })),
    line: 2,
    reason: /without a result or an error/,
  },
  {
    problem: "an unsupported format",
    jsonl: lines(header, request("private-request")),
    line: 2,
    reason: /doesn't support the format/,
  },
])("$problem is explained by line, without quoting the session", async (example) => {
  const message = await refusal(example.jsonl);

  expect(message).toContain(`Can't read line ${example.line} of this Codex session.`);
  expect(message).toMatch(example.reason);
  expect(message).not.toContain("private-");
});
