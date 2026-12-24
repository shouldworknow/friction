import type { Detection } from "../core/redaction/engine.ts";
import { beforeAll, describe, expect, test } from "vite-plus/test";
import { hash } from "node:crypto";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DisclosureCheck, redactSession } from "../operations/redaction/index.ts";
import { openKingfisher } from "../integrations/kingfisher.ts";
import { prepareCodexImport, projectCodexSource as project } from "../operations/codex/index.ts";
const projectCodexSource = (jsonl: string) => project(jsonl, async () => []);

const id = "0ea2a176-c725-43fc-9d79-eab51264b182";
const meta = {
  type: "session_meta",
  payload: { id, cwd: "private-path", base_instructions: "private-settings" },
};
function transcript(...events: unknown[]) {
  return [meta, ...events].map((entry) => JSON.stringify(entry)).join("\n") + "\n";
}
function event(turn: string, type: string, fields: Record<string, unknown> = {}) {
  return { type: "event_msg", payload: { type, turn_id: turn, thread_id: id, ...fields } };
}
function item(turn: string, value: unknown, start?: number, end?: number) {
  return event(turn, "item_completed", { item: value, started_at_ms: start, completed_at_ms: end });
}
function request(turn: string, text: string) {
  return item(turn, { type: "UserMessage", content: [{ type: "text", text }] });
}
function message(turn: string, text: string, phase: string) {
  return item(turn, { type: "AgentMessage", content: [{ type: "Text", text }], phase });
}
function finish(turn: string, text: string) {
  return event(turn, "task_complete", { last_agent_message: text });
}
test("a conversation without calls keeps visible messages once and excludes private event streams", async () => {
  const projected = await projectCodexSource(
    transcript(
      event("a", "task_started"),
      request("a", "Plan a cycle"),
      item("a", { type: "Reasoning", text: "private-thought" }),
      message("a", "Checking capacity", "commentary"),
      item("a", { type: "CommandExecution", command: "private-command" }),
      message("a", "Here's the plan", "final_answer"),
      finish("a", "Here's the plan"),
      request("b", "Change the dates"),
      finish("b", "Done"),
    ),
  );
  expect(projected.source).toMatchObject({
    type: "codex",
    externalId: id,
    records: [
      { kind: "request", line: 3, turn: 1, text: "Plan a cycle" },
      { kind: "agent", line: 5, turn: 1, phase: "intermediate", text: "Checking capacity" },
      { kind: "agent", line: 7, turn: 1, phase: "final", text: "Here's the plan" },
      { kind: "request", line: 9, turn: 2, text: "Change the dates" },
      { kind: "agent", line: 10, turn: 2, phase: "final", text: "Done" },
    ],
  });
  expect(projected.completedTurns).toBe(2);
  expect(JSON.stringify(projected)).not.toContain("private-");
});

test("keeps a single gap for an interrupted turn and leaves a pending tail out of storage", async () => {
  const events = [
    request("a", "One"),
    finish("a", "First"),
    request("b", "private-aborted"),
    event("b", "turn_aborted", { reason: "interrupted" }),
    request("c", "Three"),
    finish("c", "Third"),
    request("d", "Four"),
  ];
  const initial = await projectCodexSource(transcript(...events));
  expect(initial).toMatchObject({ completedTurns: 2, omittedTurns: [2], pendingTurns: [4] });
  expect(initial.source.records.map((r) => r.kind)).toEqual([
    "request",
    "agent",
    "omission",
    "request",
    "agent",
  ]);
  expect(initial.source.records[2]).toEqual({
    kind: "omission",
    turn: 2,
    line: 4,
    reason: "interrupted",
  });
  expect(JSON.stringify(initial)).not.toMatch(/private|Four/);
  const appended = await projectCodexSource(transcript(...events, finish("d", "Fourth")));
  expect(appended.source.records.slice(0, 5)).toEqual(initial.source.records);
  expect(appended.pendingTurns).toEqual([]);
});

test("reimport skips standalone compaction and keeps turns containing inline compaction", async () => {
  const first = [request("a", "One"), finish("a", "First")];
  const compact = { type: "ContextCompaction", id: "compact" };
  const resumed = await projectCodexSource(
    transcript(
      ...first,
      event("b", "task_started"),
      item("b", compact),
      event("b", "task_complete", { last_agent_message: null }),
      request("c", "Three"),
      item("c", compact),
      finish("c", "Third"),
    ),
  );
  expect(resumed).toMatchObject({ completedTurns: 2, omittedTurns: [], pendingTurns: [] });
  const initial = await projectCodexSource(transcript(...first));
  expect(resumed.source.records).toMatchObject([
    ...initial.source.records,
    { turn: 3, kind: "request", text: "Three", line: 7 },
    { turn: 3, kind: "agent", text: "Third", line: 9 },
  ]);
});

test("a dangling call makes its entire turn incomplete even with a task summary", async () => {
  const unfinished = event("b", "item_started", { item: { type: "McpToolCall", id: "missing" } });
  const result = await projectCodexSource(
    transcript(
      request("a", "Hello"),
      finish("a", "Hi"),
      request("b", "private-partial"),
      unfinished,
      finish("b", "private-fallback"),
    ),
  );
  expect(result.pendingTurns).toEqual([2]);
  expect(JSON.stringify(result)).not.toContain("private-");
  await expect(projectCodexSource(transcript(request("a", "private")))).rejects.toThrow(
    /completed/,
  );
});

function call(tool: string, result: unknown) {
  return {
    type: "McpToolCall",
    id: tool,
    server: "harbor",
    tool,
    arguments: { token: "private-token", id: "LARGE-ID" },
    status: "completed",
    result,
  };
}
const feedback = {
  content: [
    { type: "text", text: "Some hidden" },
    { type: "image", data: "private-blob" },
  ],
  structuredContent: { total: 3, id: "LARGE-ID" },
  _meta: { hidden: "private-meta" },
};
test("linked calls follow event time even when Feedback arrives in reverse order", async () => {
  const jsonl = transcript(
    request("a", "Find it"),
    finish("a", "Okay"),
    request("b", "Check access"),
    item(
      "b",
      call("teams", { isError: true, content: [{ type: "text", text: "Denied" }] }),
      30,
      40,
    ),
    item("b", call("projects", feedback), 20, 50),
    finish("b", "Done"),
  ).replaceAll('"LARGE-ID"', "9007199254740993");
  const { records } = (await projectCodexSource(jsonl)).source;
  expect(records.slice(3, 7)).toMatchObject([
    {
      kind: "action",
      turn: 2,
      server: "harbor",
      tool: "projects",
      line: 6,
      timestamp: "1970-01-01T00:00:00.020Z",
      payloadJson: '{"token":"[REDACTED]","id":9007199254740993}',
    },
    { kind: "action", tool: "teams", line: 5 },
    { kind: "feedback", actionPosition: 5, status: "failed", line: 5 },
    {
      kind: "feedback",
      actionPosition: 4,
      status: "completed",
      line: 6,
      timestamp: "1970-01-01T00:00:00.050Z",
      originalBytes: Buffer.byteLength(
        JSON.stringify(feedback).replace('"LARGE-ID"', "9007199254740993"),
      ),
    },
  ]);
  expect(JSON.stringify(records[6])).toMatch(
    /Some hidden.*omitted.*structuredContent.*9007199254740993/,
  );
  expect(JSON.stringify(records)).not.toContain("private-");
});

test("keeps the call and Feedback when Codex has replaced oversized arguments with null", async () => {
  const tool = { ...call("find", feedback), arguments: null };
  const { source } = await projectCodexSource(
    transcript(request("a", "Check"), item("a", tool), finish("a", "Done")),
  );
  expect(source.records).toMatchObject([
    { kind: "request" },
    { kind: "action", tool: "find", payloadJson: "null" },
    { kind: "feedback", actionPosition: 2, status: "completed" },
    { kind: "agent" },
  ]);
});

test("preserves failed transport errors, ties, explicit starts and missing times", async () => {
  const started = event("a", "item_started", {
    item: { type: "McpToolCall", id: "find" },
    started_at_ms: 30,
  });
  const failure = {
    ...call("find", null),
    status: "failed",
    error: { message: "timeout", token: "private-token" },
  };
  const result = await projectCodexSource(
    transcript(request("a", "hello"), started, item("a", failure, 30, 30), finish("a", "Bye")),
  );
  expect(result.source.records).toMatchObject([
    { kind: "request" },
    { kind: "action", line: 3 },
    {
      kind: "feedback",
      status: "failed",
      actionPosition: 2,
      line: 4,
      payloadJson: '{"message":"timeout","token":"[REDACTED]"}',
    },
    { kind: "agent" },
  ]);
});

test("large Records retain a redacted prefix and original byte count in valid JSON", async () => {
  const huge = "🚆".repeat(1024 * 1024 + 256);
  const result = { content: [{ type: "text", text: "token=private-test " + huge }] };
  const { records } = (
    await projectCodexSource(
      transcript(request("a", huge), item("a", call("files", result)), finish("a", "OK")),
    )
  ).source;
  expect(records[0].truncated).toBe(true);
  expect(records[0].originalBytes).toBe(Buffer.byteLength(huge));
  const reply = records[2];
  expect(reply?.truncated).toBe(true);
  expect(reply?.originalBytes).toBe(Buffer.byteLength(JSON.stringify(result)));
  const saved = JSON.stringify(records);
  expect(saved).toContain("[REDACTED]");
  expect(saved).not.toContain("private-");
  expect(saved.length).toBeLessThan(3 * 1024 * 1024);
});

test("rejects malformed or mixed input with safe line diagnostics", async () => {
  const invalid = [
    transcript(meta),
    transcript({
      ...request("a", "private-request"),
      payload: {
        ...request("a", "private-request").payload,
        thread_id: "0ea2a176-c725-43fc-9d79-eab51264b183",
      },
    }),
    transcript(item("a", { ...call("private-tool", null), status: "completed" })),
    transcript(item("a", { ...call("private-tool", feedback), arguments: undefined })),
    transcript(item("a", { type: "UserMessage", content: "private-request" })),
    transcript() + "private-invalid",
  ];
  for (const raw of invalid)
    await expect(projectCodexSource(raw)).rejects.toThrow(
      /^Invalid or unsupported Codex session at line 2\.$/,
    );
});

test("interrupted attempts stay excluded even if Codex later writes a summary", async () => {
  const pending = await projectCodexSource(
    transcript(
      request("a", "One"),
      finish("a", "Two"),
      request("b", "private-aborted"),
      event("b", "turn_aborted"),
      finish("b", "private-final"),
    ),
  );
  expect(pending.pendingTurns).toEqual([2]);
  expect(JSON.stringify(pending)).not.toContain("private-");
  await expect(
    projectCodexSource(
      transcript(
        event("a", "turn_aborted"),
        event("b", "task_complete", { last_agent_message: null }),
      ),
    ),
  ).rejects.toThrow(/at line 3/);
});

test("joins adjacent message parts before masking credentials and matching a final answer", async () => {
  const mixed = item("a", {
    type: "UserMessage",
    content: ["pass", "word=demo", "_shadow", "\nRetry"].map((text) => ({ type: "text", text })),
  });
  const answer = item("a", {
    type: "AgentMessage",
    content: ["Task ", "complete"].map((text) => ({ type: "Text", text })),
  });
  const { source } = await projectCodexSource(
    transcript(mixed, answer, finish("a", "Task complete")),
  );
  expect(source.records).toMatchObject([
    { kind: "request", text: "password=[REDACTED]\nRetry" },
    { kind: "agent", text: "Task complete", phase: "final", line: 3 },
  ]);
});

test.each(["", "\n"])(
  "masks across text blocks separated by %j and marks attachments",
  async (separator) => {
    const mixed = item("a", {
      type: "UserMessage",
      content: [
        { type: "text", text: "my password=" + separator },
        { type: "text", text: "private-password" },
        { type: "image", url: "private-image" },
      ],
    });
    const result = await projectCodexSource(transcript(mixed, finish("a", "Done")));
    expect(JSON.stringify(result)).not.toContain("private-");
    expect(result.source.records[0]).toMatchObject({
      text: "my password=" + separator + "[REDACTED]\n[non-text content omitted]",
    });
  },
);

test("a visible commentary and a final answer that redact identically are separate messages", async () => {
  const result = await projectCodexSource(
    transcript(
      request("a", "Check"),
      message("a", "A@domain.test", "commentary"),
      finish("a", "B@domain.test"),
    ),
  );
  expect(result.source.records.slice(1)).toMatchObject([
    { phase: "intermediate" },
    { phase: "final" },
  ]);
});

test("unknown times keep transcript order and a skewed clock never puts Feedback before its Action", async () => {
  const result = await projectCodexSource(
    transcript(
      request("a", "Query"),
      item("a", call("skew", feedback), 60, 50),
      message("a", "Next", "commentary"),
      item("a", call("later", feedback), 10, 20),
      finish("a", "Done"),
    ),
  );
  expect(result.source.records.map((r) => r.kind)).toEqual([
    "request",
    "action",
    "feedback",
    "agent",
    "action",
    "feedback",
    "agent",
  ]);
  expect(result.source.records[2]).toMatchObject({
    timestamp: "1970-01-01T00:00:00.050Z",
    actionPosition: 2,
  });
});

test("transport diagnostics stay private and metadata alone cannot stand in for Feedback", async () => {
  const both = {
    ...call("find", feedback),
    status: "failed",
    error: { message: "Timeout", internal: "private-debug" },
  };
  const projected = await projectCodexSource(
    transcript(request("a", "Go"), item("a", both), finish("a", "Done")),
  );
  const data = JSON.stringify(projected);
  expect(data).toContain("Some hidden");
  expect(data).toContain("Timeout");
  expect(data).not.toContain("private-");
  await expect(
    projectCodexSource(
      transcript(
        request("a", "Go"),
        item("a", call("find", { _meta: { token: "private" } })),
        finish("a", "Done"),
      ),
    ),
  ).rejects.toThrow(/at line 3/);
});

test("only promotes an unphased message when the original text matches the final answer", async () => {
  const unphased = item("a", {
    type: "AgentMessage",
    content: [{ type: "Text", text: "A@domain.test" }],
  });
  const result = async (answer: string) =>
    (
      await projectCodexSource(transcript(request("a", "Check"), unphased, finish("a", answer)))
    ).source.records.slice(1);
  expect(await result("A@domain.test")).toMatchObject([{ line: 3, phase: "final" }]);
  expect(await result("B@domain.test")).toMatchObject([
    { phase: "intermediate" },
    { phase: "final" },
  ]);
});

test("redacts a credential continued in the next MCP text block", async () => {
  const result = {
    content: [
      { type: "text", text: "token=" },
      { type: "text", text: "private-password" },
      { type: "text", text: "Warning" },
    ],
  };
  const projected = await projectCodexSource(
    transcript(request("a", "Check"), item("a", call("check", result)), finish("a", "Done")),
  );
  expect(JSON.stringify(projected)).not.toContain("private-");
  expect(JSON.stringify(projected)).toContain("Warning");
});

test("only eligible fields reach detection, and scanner failures do not expose input", async () => {
  const raw = transcript(
    request("a", "private-interrupted"),
    event("a", "turn_aborted"),
    request("b", "Go"),
    item("b", call("lookup", { ...feedback, structuredContent: { blob: "private-image" } })),
    finish("b", "Done"),
    request("c", "private-pending"),
  );
  const seen: string[] = [];
  await project(raw, async (text) => {
    seen.push(text);
    return [];
  });
  expect(seen).toContain("lookup");
  expect(seen.join(" ")).not.toMatch(/private-(interrupted|pending|image|blob|meta)/);
  await expect(
    project(raw, async () => {
      throw new Error("private-error");
    }),
  ).rejects.toThrow(
    /^Credential inspection failed\. Check the Kingfisher installation and retry\.$/,
  );
});

test("masks possible credentials in messages, tool names, keys, results and errors", async () => {
  const value = "demo_candidate_582";
  const action = {
    ...call(value, { content: [{ type: "text", text: "authentication=" + value }] }),
    server: value,
    arguments: { [value]: true },
    error: { message: value },
  };
  const result = await projectCodexSource(
    transcript(request("a", "🪁 " + value), item("a", action), finish("a", "Done")),
  );
  expect(JSON.stringify(result)).not.toContain(value);
  expect(result.source.records).toMatchObject([
    { text: "🪁 [REDACTED]" },
    {
      server: "[REDACTED]",
      tool: "[REDACTED]",
      payloadJson: '{"[REDACTED]":true}',
      redactions: [
        { category: "credential", reason: "Copy of a possible credential in this session" },
      ],
    },
    {
      payloadJson: JSON.stringify({
        result: { content: [{ type: "text", text: "authentication=[REDACTED]" }] },
        error: { message: "[REDACTED]" },
      }),
    },
    { text: "Done" },
  ]);
  expect(result).not.toHaveProperty("reveal");
  expect(result).not.toHaveProperty("forConfirmation");
});

async function skipLongFields(text: string): Promise<Detection[]> {
  return text.length > 10 ? [{ kind: "uninspectable", start: 0, end: text.length }] : [];
}
test("an isolated uninspectable field stays omitted on confirmation", async () => {
  const raw = transcript(request("a", "private-unscanned"), finish("a", "Done"));
  const result = await project(raw, skipLongFields);
  expect(result.source.records).toMatchObject([
    { text: "[OMITTED]", redactions: [{ category: "omission", reason: "Incomplete inspection" }] },
    { text: "Done" },
  ]);
});

test("truncation uses the masked size when a possible credential expands or shrinks", async () => {
  const messages = [
    "authentication=X\n" + ".".repeat(4 * 1024 * 1024 - 31) + "TAIL",
    "authentication=" + "q".repeat(100) + "\n" + ".".repeat(4 * 1024 * 1024 - 60) + "TAIL",
  ];
  for (const [i, text] of messages.entries()) {
    const result = await projectCodexSource(transcript(request("a", text), finish("a", "Done")));
    const record = result.source.records[0];
    expect(record).toMatchObject({
      kind: "request",
      redactions: [{ category: "credential" }],
    });
    expect(!!record.truncated).toBe(i === 0);
    const saved = JSON.stringify(record);
    expect(saved).toContain("authentication=[REDACTED]");
    expect(saved.includes("TAIL")).toBe(i === 1);
  }
}, 20000);

test("wrapped Bearer values and embedded private fields stay out of eligible content", async () => {
  const content = ["Bearer", "private_mcp", "Payment plan Basic", "Quota warning"].map((text) => ({
    type: "text",
    text,
  }));
  const raw = transcript(
    request(
      "a",
      'Paste Bearer\nprivate_token\nbody {"_meta":{"info":"private_meta"},"blob":"private_data","title":"ok"}',
    ),
    item("a", call("lookup", { content })),
    finish("a", "Done"),
  );
  const result = await projectCodexSource(raw);
  expect(JSON.stringify(result.source)).not.toContain("private_");
  expect(JSON.stringify(result)).toContain("Quota warning");
  expect(JSON.stringify(result)).toContain("title");
});

const disclosureCases = [
  {
    events: [request("two", '**Password:** ["demo_tide"]')],
    expected: [{ text: "**Password:** [REDACTED]" }],
  },
  {
    events: [request("two", 'curl -H "X-API-Key: demo_tide" https://example.invalid')],
    expected: [{ text: 'curl -H "X-API-Key: [REDACTED]" https://example.invalid' }],
  },
  {
    events: [
      request("two", "Retry"),
      item("two", {
        ...call("login", { content: [] }),
        arguments: { password: '["demo_tide"]\n' },
      }),
    ],
    expected: [
      { text: "Retry" },
      { kind: "action", payloadJson: '{"password":"[REDACTED]"}' },
      { kind: "feedback" },
    ],
  },
];

describe("session isolation with Kingfisher", () => {
  let scanner: Awaited<ReturnType<typeof openKingfisher>>;
  beforeAll(async () => {
    scanner = await openKingfisher();
    return () => scanner[Symbol.asyncDispose]();
  }, 90_000);

  test("concurrent sessions can share the offline scanner without sharing credentials", async () => {
    const value = "AIza" + hash("sha256", "fictional project", "base64url").slice(0, 35);
    // Appending letters prevents a standalone provider match.
    const unlabelled = { kind: "text", input: value + "xyz" } as const;
    const [identified, independent] = await Promise.all([
      redactSession([unlabelled, { kind: "text", input: value }], scanner.detect),
      redactSession([unlabelled], scanner.detect),
    ]);
    expect(identified.records[0]?.preview).toBe("[REDACTED]xyz");
    expect(independent.records[0]?.preview).toBe(unlabelled.input);
  });

  test.each(disclosureCases)(
    "flags a saved echo on reimport (%#)",
    async ({ events, expected }) => {
      using data = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
      const path = join(data.path, "export.jsonl");
      const echo = "Retry demo_tide after 30s";
      const first = [request("one", echo), finish("one", "OK")];
      using initial = new DisclosureCheck();
      writeFileSync(path, transcript(...first));
      const original = await prepareCodexImport({ path }, scanner.detect, initial);
      expect(original.source.records[0]).toMatchObject({ text: echo });
      expect(await initial.matches(echo, false)).toBe(false);

      using resumed = new DisclosureCheck();
      writeFileSync(path, transcript(...first, ...events, finish("two", "Done")));
      const next = await prepareCodexImport({ path }, scanner.detect, resumed);
      expect(next.source.records).toMatchObject([
        { text: "Retry [REDACTED] after 30s" },
        { text: "OK" },
        ...expected,
        { text: "Done" },
      ]);
      expect(await resumed.matches(echo, false)).toBe(true);
      expect(JSON.stringify(next)).not.toContain("demo_tide");
    },
  );
});
