import { expect, test } from "vite-plus/test";
import { claude } from "../../operations/claude/index.ts";
import { projectSource } from "../../operations/session/index.ts";
import { answer, block, request, result, transcript } from "../../testing/claude-session.ts";

const said = request("a", "private-request");
const otherSession = "5c1d9a52-8f0e-4b7a-9a3c-2f6f1f0f7b12";

async function refusal(jsonl: string) {
  return projectSource(claude, jsonl, async () => []).then(
    () => "The session was read.",
    (error: unknown) => (error instanceof Error ? error.message : "Unknown failure"),
  );
}

test.for([
  {
    problem: "an unfinished line",
    jsonl: `${transcript(said)}{"private-cut`,
    line: 2,
    reason: /isn't complete JSON.*Claude Code.*try again/,
  },
  {
    problem: "an entry from another session",
    jsonl: transcript(said, { ...answer("m1", "private-answer"), sessionId: otherSession }),
    line: 2,
    reason: /belongs to another session/,
  },
  {
    problem: "a request without content",
    jsonl: transcript(request("a", 7)),
    line: 1,
    reason: /doesn't support the format.*Claude Code/,
  },
  {
    problem: "a block without a type",
    jsonl: transcript(said, block("m1", null, { text: "private-answer" })),
    line: 2,
    reason: /doesn't support the format/,
  },
  {
    problem: "a call without input",
    jsonl: transcript(
      said,
      block("m1", "tool_use", { type: "tool_use", id: "t1", name: "mcp__harbor__private-tool" }),
    ),
    line: 2,
    reason: /doesn't support the format/,
  },
])("$problem is explained by line, without quoting the session", async (example) => {
  const message = await refusal(example.jsonl);

  expect(message).toContain(`Can't read line ${example.line} of this Claude Code session.`);
  expect(message).toMatch(example.reason);
  expect(message).not.toContain("private-");
});

test("a file that names no session is refused", async () => {
  expect(await refusal('{"type":"summary"}\n')).toMatch(/No Claude Code session.*right file/);
});

test.for([
  { session: "without a completed turn", entries: [said] },
  { session: "with only a result", entries: [result("a", "t1", "private-output")] },
])("a session $session can't be imported", async ({ entries }) => {
  expect(await refusal(transcript(...entries))).toBe("No completed conversation turns to import.");
});
