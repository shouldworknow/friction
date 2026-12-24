import { expect, test } from "vite-plus/test";
import { requiredCapture } from "../core/redaction/captures.ts";
import { redactSpans } from "../core/redaction/engine.ts";

test("applies detections in original UTF-16 coordinates and keeps only safe metadata", () => {
  const text = "📝 token FIRST, SECOND. Retry";
  const provider = {
    kind: "provider",
    confidence: "high",
    start: 9,
    end: 14,
    secret: "FIRST",
  } as const;
  const result = redactSpans(text, [{ kind: "credential", start: 16, end: 22 }, provider]);
  expect(result.preview).toBe("📝 token [REDACTED], [REDACTED]. Retry");
  expect(result.redactions).toEqual([
    { start: 9, end: 14, category: "credential", reason: "Recognized provider credential" },
    { start: 16, end: 22, category: "credential", reason: "Credential in context" },
  ]);
  expect(JSON.stringify(result)).not.toMatch(/FIRST|SECOND/);
});

test("permanently masks uncertain values and ignores weak provider matches", () => {
  const text = "SECRET abc ordinary xyz";
  const result = redactSpans(text, [
    { kind: "provider", confidence: "medium", start: 7, end: 10 },
    { kind: "provider", confidence: "low", start: 11, end: 19 },
    { kind: "possible-credential", start: 20, end: 23 },
    { kind: "credential", start: 0, end: 6 },
  ]);
  expect(result.preview).toBe("[REDACTED] [REDACTED] ordinary [REDACTED]");
  expect(result.redactions).toEqual([
    { start: 0, end: 6, category: "credential", reason: "Credential in context" },
    {
      start: 7,
      end: 10,
      category: "credential",
      possible: true,
      reason: "Possible provider credential",
    },
    {
      start: 20,
      end: 23,
      category: "credential",
      possible: true,
      reason: "Possible credential in context",
    },
  ]);
  expect(JSON.stringify(result)).not.toMatch(/SECRET|abc|xyz/);
  expect(Object.keys(result).toSorted()).toEqual(["preview", "redactions"]);
});

test("a permanent mask protects an entire chain of overlaps regardless of detection order", () => {
  const detections = [
    { kind: "provider", confidence: "medium", start: 0, end: 5 },
    { kind: "possible-credential", start: 4, end: 9 },
    { kind: "credential", start: 8, end: 12 },
    { kind: "credential", start: 8, end: 12 },
    { kind: "possible-credential", start: 12, end: 14 },
  ] as const;
  for (const candidates of [detections, detections.toReversed()]) {
    const result = redactSpans("abcdefghijklmn!", candidates);
    expect(result.preview).toBe("[REDACTED][REDACTED]!");
    expect(result.redactions).toEqual([
      { start: 0, end: 12, category: "credential", reason: "Credential in context" },
      {
        start: 12,
        end: 14,
        category: "credential",
        possible: true,
        reason: "Possible credential in context",
      },
    ]);
  }
});

test("merges overlapping suspects and keeps their distinct reasons", () => {
  const a = { kind: "possible-credential", start: 11, end: 15 } as const;
  const b = { kind: "provider", confidence: "medium", start: 13, end: 17 } as const;
  const result = redactSpans("[REDACTED] abcdef!", [a, b, a]);
  expect(result.preview).toBe("[REDACTED] [REDACTED]!");
  expect(result.redactions).toMatchObject([
    { start: 11, end: 17, reason: "Possible credential in context" },
    { start: 11, end: 17, reason: "Possible provider credential" },
  ]);
});

test("rejects inconsistent detector coordinates without echoing input or splitting Unicode", () => {
  const text = "😄SENSITIVE";
  for (const [start, end] of [
    [-1, 2],
    [0, 12],
    [2, 2],
    [8, 2],
    [2, 3.5],
    [1, 3],
    [0, 1],
    [NaN, 2],
  ] as const) {
    expect(() => redactSpans(text, [{ kind: "credential", start, end }])).toThrow(
      /^Invalid detection range$/,
    );
  }
  expect(redactSpans(text, [{ kind: "credential", start: 0, end: 2 }]).preview).toBe(
    "[REDACTED]SENSITIVE",
  );
});

test("omits uninspectable spans and preserves unrelated diagnostics", () => {
  const result = redactSpans("bad INPUT retry", [
    { kind: "provider", confidence: "high", start: 0, end: 5 },
    { kind: "uninspectable", start: 4, end: 9 },
    { kind: "possible-credential", start: 4, end: 9 },
  ]);
  expect(result.preview).toBe("[OMITTED] retry");
  expect(result.redactions).toEqual([
    { start: 0, end: 9, category: "credential", reason: "Recognized provider credential" },
    { start: 0, end: 9, category: "omission", reason: "Incomplete inspection" },
  ]);
});

test("protects personal data and preserves weak matches even if another field was redacted", () => {
  const result = redactSpans("user@site.test /home/demo path", [
    { kind: "email", start: 0, end: 14 },
    { kind: "home", start: 15, end: 25 },
    { kind: "provider", confidence: "low", start: 23, end: 30 },
  ]);
  expect(result.preview).toBe("[REDACTED] [REDACTED] path");
  expect(result.redactions.map((r) => r.category)).toEqual(["email", "home"]);
  expect(redactSpans("opaque", []).preview).toBe("opaque");
});

test("keeps all reasons at the same location without duplicate reasons", () => {
  const context = { kind: "possible-credential", start: 0, end: 4 } as const;
  const provider = { kind: "provider", confidence: "medium", start: 0, end: 4 } as const;
  const field = redactSpans("DEMO", [context, provider, provider, context]);
  expect(field.redactions.map((r) => r.reason)).toEqual([
    "Possible credential in context",
    "Possible provider credential",
  ]);
  const hidden = redactSpans("DEMO", [
    { kind: "email", start: 0, end: 4 },
    { kind: "credential", start: 0, end: 4 },
    context,
  ]);
  expect(hidden.redactions.map((r) => r.category)).toEqual(["credential", "email"]);
});

test("all masks retain original offsets after length changes", () => {
  const result = redactSpans("A long example secret 🌐 x y", [
    { kind: "credential", start: 0, end: 21 },
    { kind: "possible-credential", start: 22, end: 24 },
    { kind: "email", start: 25, end: 26 },
    { kind: "possible-credential", start: 27, end: 28 },
  ]);
  expect(result.preview).toBe("[REDACTED] [REDACTED] [REDACTED] [REDACTED]");
  expect(result.redactions.map(({ start, end }) => [start, end])).toEqual([
    [0, 21],
    [22, 24],
    [25, 26],
    [27, 28],
  ]);
});

test("rejects unexpected scanner classifications without quoting the input", () => {
  expect(() =>
    // @ts-expect-error A native scanner can return a confidence outside its declared contract.
    redactSpans("private", [{ kind: "provider", confidence: "new", start: 0, end: 7 }]),
  ).toThrow(/^Unknown provider confidence$/);
  expect(() =>
    // @ts-expect-error Unknown detection kinds must fail closed even for inherited keys.
    redactSpans("private", [{ kind: "constructor", start: 0, end: 7 }]),
  ).toThrow(/^Unknown detection kind$/);
});

test("rejects a redaction pattern missing capture offsets without disclosing its input", () => {
  const match = /token=(\w+)/.exec("token=PRIVATE");
  expect(() => requiredCapture(match?.indices?.[1])).toThrow(
    /^Missing capture in a redaction pattern$/,
  );
});
