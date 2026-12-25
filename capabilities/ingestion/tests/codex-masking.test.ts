import type { Detection } from "../core/redaction/engine.ts";
import * as Result from "effect/Result";
import { beforeAll, describe, expect, test } from "vite-plus/test";
import { hash } from "node:crypto";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DisclosureCheck, redactSession } from "../operations/redaction/index.ts";
import { openKingfisher } from "../integrations/kingfisher.ts";
import { prepareCodexImport, projectCodexSource } from "../operations/codex/index.ts";
import { abort, call, finish, item, request, transcript } from "../testing/codex-session.ts";

const readSession = (jsonl: string) => projectCodexSource(jsonl, async () => []);
const prepare = async (...selection: Parameters<typeof prepareCodexImport>) =>
  Result.getOrThrow(await prepareCodexImport(...selection));

test("a credential named in a call's arguments is masked", async () => {
  const login = { ...call("login", { content: [] }), arguments: { token: "private-token" } };

  const { source } = await readSession(
    transcript(request("a", "Log in"), item("a", login), finish("a", "Done")),
  );

  expect(source.records[1]).toMatchObject({ payloadJson: '{"token":"[REDACTED]"}' });
});

test("large Records retain a redacted prefix and original byte count in valid JSON", async () => {
  const huge = "🚆".repeat(1024 * 1024 + 256);
  const result = { content: [{ type: "text", text: `token=private-test ${huge}` }] };
  const { records } = (
    await readSession(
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

test("joins adjacent message parts before masking credentials and matching a final answer", async () => {
  const mixed = item("a", {
    type: "UserMessage",
    content: ["pass", "word=demo", "_shadow", "\nRetry"].map((text) => ({ type: "text", text })),
  });
  const answer = item("a", {
    type: "AgentMessage",
    content: ["Task ", "complete"].map((text) => ({ type: "Text", text })),
  });
  const { source } = await readSession(transcript(mixed, answer, finish("a", "Task complete")));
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
        { type: "text", text: `my password=${separator}` },
        { type: "text", text: "private-password" },
        { type: "image", url: "private-image" },
      ],
    });
    const result = await readSession(transcript(mixed, finish("a", "Done")));
    expect(JSON.stringify(result)).not.toContain("private-");
    expect(result.source.records[0]).toMatchObject({
      text: `my password=${separator}[REDACTED]\n[non-text content omitted]`,
    });
  },
);

test("redacts a credential continued in the next MCP text block", async () => {
  const result = {
    content: [
      { type: "text", text: "token=" },
      { type: "text", text: "private-password" },
      { type: "text", text: "Warning" },
    ],
  };
  const projected = await readSession(
    transcript(request("a", "Check"), item("a", call("check", result)), finish("a", "Done")),
  );
  expect(JSON.stringify(projected)).not.toContain("private-");
  expect(JSON.stringify(projected)).toContain("Warning");
});

test("only eligible fields reach detection, and scanner failures do not expose input", async () => {
  const raw = transcript(
    request("a", "private-interrupted"),
    abort("a"),
    request("b", "Go"),
    item(
      "b",
      call("lookup", {
        content: [{ type: "image", data: "private-blob" }],
        structuredContent: { blob: "private-image" },
        _meta: { hidden: "private-meta" },
      }),
    ),
    finish("b", "Done"),
    request("c", "private-pending"),
  );
  const seen: string[] = [];
  await projectCodexSource(raw, async (text) => {
    seen.push(text);
    return [];
  });
  expect(seen).toContain("lookup");
  expect(seen.join(" ")).not.toMatch(/private-(interrupted|pending|image|blob|meta)/);
  await expect(
    projectCodexSource(raw, async () => {
      throw new Error("private-error");
    }),
  ).rejects.toThrow(
    /^Credential inspection failed\. Check the Kingfisher installation and retry\.$/,
  );
});

test("masks possible credentials in messages, tool names, keys, results and errors", async () => {
  const value = "demo_candidate_582";
  const action = {
    ...call(value, { content: [{ type: "text", text: `authentication=${value}` }] }),
    server: value,
    arguments: { [value]: true },
    error: { message: value },
  };
  const result = await readSession(
    transcript(request("a", `🪁 ${value}`), item("a", action), finish("a", "Done")),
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
  const result = await projectCodexSource(raw, skipLongFields);
  expect(result.source.records).toMatchObject([
    { text: "[OMITTED]", redactions: [{ category: "omission", reason: "Incomplete inspection" }] },
    { text: "Done" },
  ]);
});

test("truncation uses the masked size when a possible credential expands or shrinks", async () => {
  const messages = [
    `authentication=X\n${".".repeat(4 * 1024 * 1024 - 31)}TAIL`,
    `authentication=${"q".repeat(100)}\n${".".repeat(4 * 1024 * 1024 - 60)}TAIL`,
  ];
  for (const [i, text] of messages.entries()) {
    const result = await readSession(transcript(request("a", text), finish("a", "Done")));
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
  const result = await readSession(raw);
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
    const value = `AIza${hash("sha256", "fictional project", "base64url").slice(0, 35)}`;
    // Appending letters prevents a standalone provider match.
    const unlabelled = { kind: "text", input: `${value}xyz` } as const;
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
      const original = await prepare({ type: "file", path }, scanner.detect, initial);
      expect(original.source.records[0]).toMatchObject({ text: echo });
      expect(await initial.matches(echo, false)).toBe(false);

      using resumed = new DisclosureCheck();
      writeFileSync(path, transcript(...first, ...events, finish("two", "Done")));
      const next = await prepare({ type: "file", path }, scanner.detect, resumed);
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
