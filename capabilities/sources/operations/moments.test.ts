import { expect, test } from "vite-plus/test";
import type { RedactedRecord } from "../core/source.ts";
import { moments, readableContent } from "./moments.ts";

const at = "2026-12-20T09:00:00.000Z";
const request: RedactedRecord = {
  kind: "request",
  turn: 1,
  line: 1,
  timestamp: at,
  text: "Plan the cycle",
};
const lookup = (tool: string, payloadJson = "{}"): RedactedRecord => ({
  kind: "action",
  turn: 1,
  line: 2,
  timestamp: at,
  server: "harbor",
  tool,
  payloadJson,
});
const answered = (
  actionPosition: number,
  payload: unknown,
  status: "completed" | "failed" = "completed",
): RedactedRecord => ({
  kind: "feedback",
  turn: 1,
  line: 3,
  actionPosition,
  status,
  payloadJson: JSON.stringify(payload),
});
const failedWith = (payload: unknown) =>
  moments([lookup("find"), answered(1, payload, "failed")])[0];

test("a call is one moment, wherever its Feedback arrived", () => {
  const found = moments([
    request,
    lookup("find"),
    lookup("list"),
    answered(3, { content: [] }),
    answered(2, { content: [] }),
  ]);

  const call = { kind: "call", at, hidden: 0, server: "harbor", failed: false, error: null };
  expect(found).toEqual([
    { kind: "request", position: 1, at, hidden: 0, text: "Plan the cycle", shortened: false },
    { ...call, position: 2, tool: "find", feedbackPosition: 5 },
    { ...call, position: 3, tool: "list", feedbackPosition: 4 },
  ]);
});

test("a long message keeps its start", () => {
  const [moment] = moments([{ ...request, text: "a".repeat(601) }]);

  expect(moment).toMatchObject({ text: `${"a".repeat(599)}…`, shortened: true });
});

test("a message that the import cut off is shortened too", () => {
  const [moment] = moments([{ ...request, truncated: true, originalBytes: 5_000_000 }]);

  expect(moment).toMatchObject({ text: "Plan the cycle", shortened: true });
});

test.for([
  [
    "a result",
    {
      isError: true,
      content: [
        { type: "text", text: "No such issue." },
        { type: "text", text: "Try list." },
      ],
    },
    "No such issue. Try list.",
  ],
  ["an error", { code: -32602, message: "Unknown  argument" }, "Unknown argument"],
  [
    "a result with an error",
    { result: { content: [] }, error: { message: "Timed out" } },
    "Timed out",
  ],
  ["a result without text", { isError: true, content: [] }, null],
  ["nothing", null, null],
  ["a long result", { content: [{ type: "text", text: "a".repeat(300) }] }, `${"a".repeat(239)}…`],
] as const)("a failed call shows the start of what it answered, from %s", ([, payload, error]) => {
  expect(failedWith(payload)).toMatchObject({ failed: true, error });
});

test("hidden credentials count for both halves of a call, and nothing else that was masked does", () => {
  const credential = { category: "credential", reason: "One-time passcode" } as const;
  const email = { category: "email", reason: "Email address" } as const;
  const [call] = moments([
    { ...lookup("find"), redactions: [credential, email] },
    { ...answered(1, { content: [] }), redactions: [credential] },
  ]);

  expect(call).toMatchObject({ hidden: 2 });
});

test("an interrupted turn has a place of its own", () => {
  const omission: RedactedRecord = { kind: "omission", turn: 1, line: 1, reason: "interrupted" };

  expect(moments([omission, { ...request, turn: 2 }])[0]).toEqual({
    kind: "omission",
    position: 1,
    at: null,
    hidden: 0,
  });
});

test("Records opened in full keep their text as saved", () => {
  const long = "a".repeat(5000);

  expect(readableContent(7, { ...request, text: long })).toEqual({
    position: 7,
    kind: "request",
    format: "text",
    content: long,
    truncated: false,
  });
  expect(readableContent(2, lookup("find", '{"id":9007199254740993}'))).toEqual({
    position: 2,
    kind: "action",
    format: "json",
    content: '{"id":9007199254740993}',
    truncated: false,
  });
});

test("a payload that the import cut off reads as the text it kept", () => {
  const payload = { truncated: true, preview: '{"rows":["one' };
  const cut = { ...answered(1, payload), truncated: true, originalBytes: 5_000_000 } as const;

  expect(readableContent(2, cut)).toEqual({
    position: 2,
    kind: "feedback",
    format: "text",
    content: '{"rows":["one',
    truncated: true,
  });
});
