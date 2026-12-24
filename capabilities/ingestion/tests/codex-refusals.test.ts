import { expect, test } from "vite-plus/test";
import { projectCodexSource } from "../operations/codex/index.ts";
import { call, event, finish, header, item, request } from "../testing/codex-session.ts";

const otherSession = "0ea2a176-c725-43fc-9d79-eab51264b183";
const said = request("a", "private-request");
const ended = finish("a", "private-answer");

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
    jsonl: lines(header, event("a", "task_started", { thread_id: otherSession })),
    line: 2,
    reason: /belongs to another session/,
  },
  {
    problem: "an event after its turn ended",
    jsonl: lines(header, said, ended, said),
    line: 4,
    reason: /turn that had already ended/,
  },
  {
    problem: "a turn without a conversation",
    jsonl: lines(header, ended),
    line: 2,
    reason: /without any messages or calls/,
  },
  {
    problem: "a call without a result",
    jsonl: lines(header, item("a", call("private-tool", null))),
    line: 2,
    reason: /without a result or an error/,
  },
  {
    problem: "a result with only metadata",
    jsonl: lines(header, item("a", call("private-tool", { _meta: { token: "private-token" } }))),
    line: 2,
    reason: /without a result or an error/,
  },
  {
    problem: "a call without arguments",
    jsonl: lines(header, item("a", { ...call("private-tool", null), arguments: undefined })),
    line: 2,
    reason: /doesn't support the format/,
  },
  {
    problem: "a message without content blocks",
    jsonl: lines(header, item("a", { type: "UserMessage", content: "private-request" })),
    line: 2,
    reason: /doesn't support the format/,
  },
])("$problem is explained by line, without quoting the session", async (example) => {
  const message = await refusal(example.jsonl);

  expect(message).toContain(`Can't read line ${example.line} of this Codex session.`);
  expect(message).toMatch(example.reason);
  expect(message).not.toContain("private-");
});
