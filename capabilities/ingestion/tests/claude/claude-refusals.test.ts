import { expect, test } from "vite-plus/test";
import { SessionRefused } from "../../core/errors.ts";
import { formats } from "../../operations/session/formats.ts";
import { projectSource } from "../../operations/session/index.ts";
import { answer, block, request, result, transcript } from "../../testing/claude-session.ts";

const said = request("a", "private-request");
const otherSession = "5c1d9a52-8f0e-4b7a-9a3c-2f6f1f0f7b12";

const read = (jsonl: string) => projectSource(formats.claude, jsonl, async () => []);

test.for([
  {
    session: "an unfinished line",
    jsonl: `${transcript(said)}{"private-cut`,
    line: 2,
    problem: "notJson",
  },
  {
    session: "an entry from another session",
    jsonl: transcript(said, { ...answer("m1", "private-answer"), sessionId: otherSession }),
    line: 2,
    problem: "otherSession",
  },
  {
    session: "a request without content",
    jsonl: transcript(request("a", 7)),
    line: 1,
    problem: "unsupported",
  },
  {
    session: "a block without a type",
    jsonl: transcript(said, block("m1", null, { text: "private-answer" })),
    line: 2,
    problem: "unsupported",
  },
  {
    session: "a call without input",
    jsonl: transcript(
      said,
      block("m1", "tool_use", { type: "tool_use", id: "t1", name: "mcp__harbor__private-tool" }),
    ),
    line: 2,
    problem: "unsupported",
  },
] as const)(
  "$session is reported by line, without quoting it",
  async ({ jsonl, line, problem }) => {
    const reason = { _tag: "UnreadableLine", agent: "claude", line, problem } as const;

    await expect(read(jsonl)).rejects.toThrow(new SessionRefused({ reason }));
  },
);

test("a file that names no session is refused", async () => {
  await expect(read('{"type":"summary"}\n')).rejects.toThrow(
    new SessionRefused({ reason: { _tag: "NoSession", agent: "claude" } }),
  );
});

test.for([
  { session: "without a completed turn", entries: [said] },
  { session: "with only a result", entries: [result("a", "t1", "private-output")] },
])("a session $session can't be imported", async ({ entries }) => {
  await expect(read(transcript(...entries))).rejects.toThrow(
    new SessionRefused({ reason: { _tag: "NoCompletedTurn" } }),
  );
});
