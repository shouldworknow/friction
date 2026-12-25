import { describe, expect, test } from "vite-plus/test";
import { requiredCapture } from "../core/redaction/captures.ts";
import { redactSpans } from "../core/redaction/engine.ts";

const recognized = { category: "credential", reason: "Recognized provider credential" };
const possiblyRecognized = {
  category: "credential",
  possible: true,
  reason: "Possible provider credential",
};
const inContext = { category: "credential", reason: "Credential in context" };
const possiblyInContext = {
  category: "credential",
  possible: true,
  reason: "Possible credential in context",
};

test("text without detections stays as it is", () => {
  expect(redactSpans("opaque", [])).toEqual({ preview: "opaque", redactions: [] });
});

test("masks are located in the original text, whatever their order", () => {
  const { preview, redactions } = redactSpans("📝 token FIRST, SECOND. Retry", [
    { kind: "credential", start: 16, end: 22 },
    { kind: "provider", confidence: "high", start: 9, end: 14 },
  ]);

  expect(preview).toBe("📝 token [REDACTED], [REDACTED]. Retry");
  expect(redactions).toEqual([
    { start: 9, end: 14, ...recognized },
    { start: 16, end: 22, ...inContext },
  ]);
});

test("a detector can't pass the value itself along", () => {
  const detection = { kind: "credential", start: 0, end: 5, secret: "FIRST" } as const;

  expect(redactSpans("FIRST", [detection])).toEqual({
    preview: "[REDACTED]",
    redactions: [{ start: 0, end: 5, ...inContext }],
  });
});

test.for([
  { kind: "email", category: "email" },
  { kind: "home", category: "home" },
] as const)("a detected $kind is masked under its own category", ({ kind, category }) => {
  const { preview, redactions } = redactSpans("open PERSONAL", [{ kind, start: 5, end: 13 }]);

  expect(preview).toBe("open [REDACTED]");
  expect(redactions).toMatchObject([{ category }]);
});

describe("uncertain matches", () => {
  test("a possible credential is masked and marked as possible", () => {
    const { preview, redactions } = redactSpans("abc xyz", [
      { kind: "provider", confidence: "medium", start: 0, end: 3 },
      { kind: "possible-credential", start: 4, end: 7 },
    ]);

    expect(preview).toBe("[REDACTED] [REDACTED]");
    expect(redactions).toEqual([
      { start: 0, end: 3, ...possiblyRecognized },
      { start: 4, end: 7, ...possiblyInContext },
    ]);
  });

  test("a match of low confidence is ignored, even where it overlaps a mask", () => {
    const { preview } = redactSpans("/home/demo path", [
      { kind: "home", start: 0, end: 10 },
      { kind: "provider", confidence: "low", start: 8, end: 15 },
    ]);

    expect(preview).toBe("[REDACTED] path");
  });
});

describe("overlapping detections", () => {
  const chain = [
    { kind: "provider", confidence: "medium", start: 0, end: 5 },
    { kind: "possible-credential", start: 4, end: 9 },
    { kind: "credential", start: 8, end: 12 },
  ] as const;

  test.for([
    { order: "in order", detections: chain },
    { order: "in reverse", detections: chain.toReversed() },
  ])("a chain of overlaps gets one mask when detected $order", ({ detections }) => {
    expect(redactSpans("abcdefghijklmn!", detections)).toEqual({
      preview: "[REDACTED]mn!",
      redactions: [{ start: 0, end: 12, ...inContext }],
    });
  });

  test("a match inside a longer one doesn't shorten the mask", () => {
    const { preview } = redactSpans("SECRET retry", [
      { kind: "credential", start: 0, end: 6 },
      { kind: "credential", start: 1, end: 3 },
    ]);

    expect(preview).toBe("[REDACTED] retry");
  });

  test("values that only touch are masked separately", () => {
    expect(
      redactSpans("abcdef!", [
        { kind: "credential", start: 0, end: 4 },
        { kind: "possible-credential", start: 4, end: 6 },
      ]),
    ).toEqual({
      preview: "[REDACTED][REDACTED]!",
      redactions: [
        { start: 0, end: 4, ...inContext },
        { start: 4, end: 6, ...possiblyInContext },
      ],
    });
  });
});

describe("the reasons for a mask", () => {
  test("are each given once", () => {
    const context = { kind: "possible-credential", start: 0, end: 4 } as const;
    const provider = { kind: "provider", confidence: "medium", start: 2, end: 6 } as const;

    const { redactions } = redactSpans("abcdef!", [context, provider, provider, context]);

    expect(redactions).toEqual([
      { start: 0, end: 6, ...possiblyInContext },
      { start: 0, end: 6, ...possiblyRecognized },
    ]);
  });

  test("leave out suspicions once something is certain", () => {
    const { redactions } = redactSpans("DEMO", [
      { kind: "email", start: 0, end: 4 },
      { kind: "credential", start: 0, end: 4 },
      { kind: "possible-credential", start: 0, end: 4 },
    ]);

    expect(redactions.map(({ category }) => category)).toEqual(["credential", "email"]);
  });

  test("include a failed inspection, which omits everything it overlaps", () => {
    const { preview, redactions } = redactSpans("bad INPUT retry", [
      { kind: "provider", confidence: "high", start: 0, end: 5 },
      { kind: "uninspectable", start: 4, end: 9 },
      { kind: "possible-credential", start: 4, end: 9 },
    ]);

    expect(preview).toBe("[OMITTED] retry");
    expect(redactions).toEqual([
      { start: 0, end: 9, ...recognized },
      { start: 0, end: 9, category: "omission", reason: "Incomplete inspection" },
    ]);
  });
});

describe("invalid detections", () => {
  const text = "😄SENSITIVE";

  test.for([
    { problem: "starts before the text", start: -1, end: 2 },
    { problem: "ends after the text", start: 0, end: 12 },
    { problem: "is empty", start: 2, end: 2 },
    { problem: "ends before it starts", start: 8, end: 2 },
    { problem: "ends between two offsets", start: 2, end: 3.5 },
    { problem: "starts inside a character", start: 1, end: 3 },
    { problem: "ends inside a character", start: 0, end: 1 },
    { problem: "has no start", start: Number.NaN, end: 2 },
  ])("a range that $problem is refused without quoting the text", ({ start, end }) => {
    expect(() => redactSpans(text, [{ kind: "credential", start, end }])).toThrow(
      /^Invalid detection range$/,
    );
  });

  test("a range around a whole emoji is masked", () => {
    const { preview } = redactSpans(text, [{ kind: "credential", start: 0, end: 2 }]);

    expect(preview).toBe("[REDACTED]SENSITIVE");
  });

  test("a confidence that the scanner doesn't declare is refused", () => {
    expect(() =>
      // @ts-expect-error The native scanner can break its declared contract at runtime.
      redactSpans("private", [{ kind: "provider", confidence: "new", start: 0, end: 7 }]),
    ).toThrow(/^Unknown provider confidence$/);
  });

  test("an unknown kind is refused, even if every object has a property of that name", () => {
    expect(() =>
      // @ts-expect-error The kind isn't one that a detector can give.
      redactSpans("private", [{ kind: "constructor", start: 0, end: 7 }]),
    ).toThrow(/^Unknown detection kind$/);
  });
});

test("a pattern without the capture it needs is an error that doesn't quote the text", () => {
  const match = /token=(\w+)/.exec("token=PRIVATE");

  expect(() => requiredCapture(match?.indices?.[1])).toThrow(
    /^Missing capture in a redaction pattern$/,
  );
});
