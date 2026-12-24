import { assert, expect, test } from "vite-plus/test";
import { actionContent, feedbackContent, messageContent } from "../operations/codex/content.ts";
import { redactCodexRecords } from "../operations/codex/redaction.ts";
import { redactSession } from "../operations/redaction/index.ts";

const noProviders = async () => [];
const omitted = "[non-text content omitted]";
const textBlock = (text: string) => ({ type: "text", text });

test("cleans malformed keys and data URLs without losing colliding values", async () => {
  const malformed = "📝\0\ud800";
  const call = {
    server: "search",
    tool: "find",
    arguments: {
      [malformed]: malformed,
      "📝��": 2,
      "data:image/png;base64,private": 3,
      "password�": "private-pass-1",
      "password\0": "private-pass-2",
    },
  };
  const { records } = await redactCodexRecords(
    "session",
    [
      { line: 1, turn: 1, kind: "request", ...messageContent(malformed) },
      { line: 2, turn: 1, kind: "action", ...actionContent(call) },
    ],
    noProviders,
  );
  expect(records).toMatchObject([
    { text: "📝��" },
    {
      payloadJson: JSON.stringify({
        "📝��": "📝��",
        "📝�� 2": 2,
        [omitted]: 3,
        "password�": "[REDACTED]",
        "password� 2": "[REDACTED]",
      }),
    },
  ]);
});

test("credentials in omitted JSON keys still protect earlier copies", async () => {
  const key = "data:text/plain;password=demo_canary;base64,QQ==";
  const { records } = await redactSession(
    [
      { kind: "text", input: "retry demo_canary" },
      { kind: "data", input: JSON.stringify({ [key]: 1 }) },
    ],
    noProviders,
  );
  expect(records.map((record) => record.preview)).toEqual([
    "retry [REDACTED]",
    JSON.stringify({ [omitted]: 1 }),
  ]);
});

test("keeps separate results for masked addresses and removes home paths throughout a turn", async () => {
  const call = {
    server: "one@example.org",
    tool: "Search two@example.org",
    arguments: {
      "one@example.org": 1,
      "two@example.org": 2,
      "[REDACTED]": 3,
      source: "/home/user/.codex/log.jsonl",
    },
    status: "failed",
    error: { message: "Cannot open C:\\Users\\user\\plan.txt" },
  };
  const { records } = await redactCodexRecords(
    "session",
    [
      {
        line: 1,
        turn: 1,
        kind: "request",
        ...messageContent("Read /Users/user/plan for one+lead@example.org"),
      },
      { line: 2, turn: 1, kind: "action", ...actionContent(call) },
      { line: 3, turn: 1, kind: "feedback", actionPosition: 2, ...feedbackContent(call) },
      { line: 4, turn: 1, kind: "agent", phase: "final", ...messageContent("Try ~/file instead") },
    ],
    noProviders,
  );
  expect(records).toMatchObject([
    { text: "Read [REDACTED] for [REDACTED]" },
    {
      server: "[REDACTED]",
      tool: "Search [REDACTED]",
      payloadJson: JSON.stringify({
        "[REDACTED]": 1,
        "[REDACTED] 2": 2,
        "[REDACTED] 3": 3,
        source: "[REDACTED]",
      }),
    },
    { status: "failed", payloadJson: '{"message":"Cannot open [REDACTED]"}' },
    { text: "Try [REDACTED] instead" },
  ]);
});

test("omits attachments and metadata in place without mistaking ordinary content for MCP blocks", () => {
  const data = { data: "sample", content: [{ type: "invoice", total: 25, blob: "private" }] };
  const expected = { data: "sample", content: [{ type: "invoice", total: 25, blob: omitted }] };
  const call = {
    server: "search",
    tool: "find",
    arguments: data,
    status: "completed",
    result: {
      content: [
        { ...textBlock("Warning"), _meta: { private: true } },
        { type: "image", data: "private", mimeType: "image/png" },
        { type: "Audio", data: "private" },
        { type: "resource", resource: { blob: "private", uri: "file:///tmp/item" } },
        { type: "resource", resource: { text: "help" } },
        { type: "video", opaque: "private" },
        { data: "private" },
        textBlock("Retry"),
      ],
      structuredContent: {
        ...data,
        _meta: { session: "private" },
        blocks: [
          { type: "image", data: "private" },
          { type: "audio", data: "private" },
          textBlock("Preview data:image/png;base64,private"),
        ],
      },
    },
  };
  expect(actionContent(call).argumentsJson).toBe(JSON.stringify(expected));
  const { resultJson } = feedbackContent(call);
  assert.isDefined(resultJson);
  expect(JSON.parse(resultJson)).toEqual({
    content: [
      { ...textBlock("Warning"), _meta: "[REDACTED]" },
      { type: "image", data: omitted, mimeType: "image/png" },
      { type: "Audio", data: omitted },
      { type: "resource", resource: { blob: omitted, uri: "file:///tmp/item" } },
      { type: "resource", resource: { text: "help" } },
      { type: "video", data: omitted },
      omitted,
      textBlock("Retry"),
    ],
    structuredContent: {
      ...expected,
      _meta: "[REDACTED]",
      blocks: [
        { type: "image", data: omitted },
        { type: "audio", data: omitted },
        textBlock(`Preview ${omitted}`),
      ],
    },
  });
  expect(data.content[0]?.blob).toBe("private");
});

test("masks private keys across non-text blocks and stops at the end of each result", async () => {
  const results = [
    {
      content: [
        textBlock("Failed to load\n-----BEGIN OPENSSH PRIVATE KEY-----"),
        textBlock("first-sentinel"),
        { type: "image", data: "private" },
        textBlock("second-sentinel\n-----END OPENSSH PRIVATE KEY-----\nRetry"),
        { type: "Text", text: "-----BEGIN RSA PRIVATE KEY-----" },
        { type: "Text", text: "third-sentinel" },
      ],
    },
    { content: [textBlock("Done")] },
  ];
  const { records } = await redactSession(
    results.map((result) => {
      const { resultJson } = feedbackContent({ status: "completed", result });
      assert.isDefined(resultJson);
      return { kind: "result", input: resultJson };
    }),
    noProviders,
  );
  expect(records.map(({ preview }): unknown => JSON.parse(preview))).toEqual([
    {
      content: [
        textBlock("Failed to load\n[REDACTED]"),
        textBlock("[REDACTED]"),
        { type: "image", data: omitted },
        textBlock("[REDACTED]\nRetry"),
        { type: "Text", text: "[REDACTED]" },
        { type: "Text", text: "[REDACTED]" },
      ],
    },
    results[1],
  ]);
});

test("key markers inside JSON keep neighboring headers private and leave complete documents", async () => {
  const headers = [{ name: "Authorization", value: "header-sentinel" }];
  const first = JSON.stringify({ headers, warning: "-----BEGIN PRIVATE KEY-----" });
  const last = JSON.stringify({ end: "-----END PRIVATE KEY-----", headers });
  const content = [
    first,
    "key-sentinel",
    "-----END PRIVATE KEY-----",
    "Done",
    "-----BEGIN PRIVATE KEY-----",
    last,
    "Retry",
  ].map(textBlock);
  const { records } = await redactSession(
    [{ kind: "result", input: JSON.stringify({ content }) }],
    noProviders,
  );
  expect(records.map(({ preview }): unknown => JSON.parse(preview))).toEqual([
    {
      content: [
        '{"headers":[{"name":"Authorization","value":"[REDACTED]"}],"warning":"[REDACTED]"}',
        "[REDACTED]",
        "[REDACTED]",
        "Done",
        "[REDACTED]",
        "[REDACTED]",
        "Retry",
      ].map(textBlock),
    },
  ]);
});
