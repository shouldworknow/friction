import { expect, test } from "vite-plus/test";
import { canContinueAt, presentContent } from "./record-content.ts";
import type { RedactedRecord } from "./source.ts";

function feedback(payloadJson: string): RedactedRecord {
  return {
    kind: "feedback",
    turn: 1,
    line: 2,
    actionPosition: 1,
    status: "completed",
    payloadJson,
  };
}

test("short overviews preserve retained content, including precise JSON numbers", () => {
  const payload = '{"id": 9007199254740993}';
  expect(presentContent(feedback(payload), "overview")).toEqual({ content: payload });
  expect(
    presentContent({ kind: "request", turn: 1, line: 1, text: "Can I undo?" }, "overview"),
  ).toEqual({ content: "Can I undo?" });
  expect(
    presentContent({ kind: "omission", turn: 2, line: 3, reason: "interrupted" }, "overview"),
  ).toEqual({ content: "interrupted" });
});

test("a compact view keeps less of long content than an overview does", () => {
  const record: RedactedRecord = { kind: "request", turn: 1, line: 1, text: "a".repeat(500) };

  expect(presentContent(record, "overview")).toEqual({ content: "a".repeat(500) });
  expect(presentContent(record, "compact")).toEqual({
    content: `${"a".repeat(199)}…`,
    shortened: true,
  });
});

test("a compact view shows the start of a long call as written, where an overview summarizes it", () => {
  const payload = JSON.stringify({ query: "is:open ".repeat(30), page: 2 });

  expect(presentContent(feedback(payload), "compact")).toEqual({
    content: `${payload.slice(0, 199)}…`,
    shortened: true,
  });
});

test("full chunks preserve exact JSON and resume before a split surrogate pair", () => {
  const payload = `${'{"id":9007199254740993, "message":"'.padEnd(7999, "a")}🐝 done"}`;
  const record = feedback(payload);
  const first = presentContent(record, "full");
  expect(first.nextContentOffset).toBe(7999);
  expect(first.contentOffset).toBe(0);
  const last = presentContent(record, "full", first.nextContentOffset);
  expect(last).toEqual({ contentOffset: 7999, content: '🐝 done"}' });
  expect([first.content, last.content].join("")).toBe(payload);
});

test("full chunks also bound serialized bytes, including JSON escape sequences", () => {
  const text = "\u0001".repeat(8000);
  const record: RedactedRecord = { kind: "agent", phase: "final", line: 2, turn: 1, text };
  const first = presentContent(record, "full");
  expect(Buffer.byteLength(JSON.stringify(first.content))).toBeLessThanOrEqual(12000);
  expect(first.nextContentOffset).toBe(first.content.length);
  expect(first.content.length).toBeGreaterThan(0);
});

test("content can always be read from its start, even when it's empty", () => {
  const request = { kind: "request", turn: 1, line: 1 } as const;
  expect(canContinueAt({ ...request, text: "📚ok" }, 0)).toBe(true);
  expect(canContinueAt({ ...request, text: "" }, 0)).toBe(true);
});

test("content continues only from the start of a character, with zero allowed for empty text", () => {
  const request = { kind: "request", turn: 1, line: 1, text: "📚ok" } as const;
  expect(canContinueAt(request, 2)).toBe(true);
  expect(presentContent(request, "full", 2)).toEqual({ contentOffset: 2, content: "ok" });
  expect(presentContent({ ...request, text: "" }, "full")).toEqual({
    contentOffset: 0,
    content: "",
  });
  for (const offset of [-1, 0.5, 1, 4, 5]) {
    expect(canContinueAt(request, offset)).toBe(false);
  }
});

test("shortened overviews show block types, messages and array lengths alongside the retained size", () => {
  const payload = JSON.stringify({
    content: [
      { type: "image", data: "x".repeat(9000) },
      { type: "text", text: "No records found ⚠️" },
    ],
    structuredContent: {
      rows: Array.from({ length: 60 }, (_, id) => ({ id })),
      warnings: ["Skipped draft"],
    },
    error: { message: "Check the query" },
  });
  const result = presentContent(feedback(payload), "overview");
  expect(result.shortened).toBe(true);
  expect(result.content.length).toBeLessThanOrEqual(800);
  for (const detail of [
    `${Buffer.byteLength(payload)} bytes`,
    "image",
    "text",
    "No records found ⚠️",
    "rows",
    "60 items",
    "Skipped draft",
    "Check the query",
  ]) {
    expect(result.content).toContain(detail);
  }
  expect(result.content).not.toContain("x".repeat(200));
});

test("late warnings and errors stay visible when many large fields precede them", () => {
  const values = Object.fromEntries(
    Array.from({ length: 20 }, (_, i) => [`data${i}`, "a".repeat(900)]),
  );
  const result = presentContent(
    feedback(
      JSON.stringify({
        ...values,
        warnings: ["Partial results"],
        error: { message: "Connection lost" },
      }),
    ),
    "overview",
  );
  expect(result.content).toContain("Partial results");
  expect(result.content).toContain("Connection lost");
  expect(result.content.length).toBeLessThanOrEqual(800);
});

test("long messages keep a well-formed prefix", () => {
  const text = `${"a".repeat(798)}📚ok`;
  const result = presentContent({ kind: "request", turn: 1, line: 1, text }, "overview");
  expect(result).toEqual({ content: `${"a".repeat(798)}…`, shortened: true });
});

test("a deeply nested payload describes its outer shape without walking the whole tree", () => {
  const deep = `${"[".repeat(20000)}null${"]".repeat(20000)}`;
  const record: RedactedRecord = {
    kind: "action",
    turn: 1,
    line: 1,
    server: "test",
    tool: "query",
    payloadJson: `{"filter":${deep},"reload":true,"ids":[]}`,
  };
  const overview = presentContent(record, "overview");
  expect(overview.content).toContain("filter");
  expect(overview.content).toContain("true");
  expect(overview.content).toContain("0 items");
});

test("nested object overviews stop at a key count and keep the original available in full", () => {
  const payload = JSON.stringify({
    result: { project: { cycle: { plan: { description: "draft".repeat(200), ready: false } } } },
  });
  const record = feedback(payload);
  const overview = presentContent(record, "overview");
  expect(overview.content).toContain('"plan": object (2 keys)');
  expect(overview.content).not.toContain("draft");
  expect(presentContent(record, "full").content).toBe(payload);
});

test("short text blocks stay visible when large structured data comes first", () => {
  const row = { title: "a".repeat(100), details: "b".repeat(200), description: "c".repeat(230) };
  const payload = JSON.stringify({
    structuredContent: { rows: [row, row, row] },
    content: [{ type: "text", text: "Results exclude draft items" }],
  });
  expect(presentContent(feedback(payload), "overview").content).toContain(
    "Results exclude draft items",
  );
});
