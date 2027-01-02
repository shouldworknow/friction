import { expect, test } from "vite-plus/test";
import { SessionRefused } from "../../core/errors.ts";
import { ScannerError } from "../../integrations/kingfisher.ts";
import { readDuringTurn, readRecords, readSession } from "../../testing/codex-records.ts";
import {
  abort,
  call,
  finish,
  found,
  item,
  request,
  sessionId,
  transcript,
} from "../../testing/codex-session.ts";

const textBlock = (text: string) => ({ type: "text", text });
const resultWith = (...texts: string[]) => ({ content: texts.map(textBlock) });
const says = (...content: object[]) => item("a", { type: "UserMessage", content });

test("a credential named in a call's arguments is masked", async () => {
  const login = { ...call("login", found), arguments: { token: "private-token" } };

  const [action] = await readDuringTurn(item("a", login));

  expect(action).toMatchObject({ payloadJson: '{"token":"[REDACTED]"}' });
});

test("a possible credential is masked wherever a call repeats it", async () => {
  const value = "demo_candidate_582";
  const lookup = {
    ...call(value, resultWith(`authentication=${value}`)),
    server: value,
    arguments: { [value]: true },
    error: { message: value },
  };

  const records = await readRecords(
    request("a", `🪁 ${value}`),
    item("a", lookup),
    finish("a", `Tried ${value}`),
  );

  expect(records).toMatchObject([
    { text: "🪁 [REDACTED]" },
    { server: "[REDACTED]", tool: "[REDACTED]", payloadJson: '{"[REDACTED]":true}' },
    {
      payloadJson: JSON.stringify({
        result: resultWith("authentication=[REDACTED]"),
        error: { message: "[REDACTED]" },
      }),
    },
    { text: "Tried [REDACTED]" },
  ]);
});

test("a masked Record gives each reason once and nothing else about the value", async () => {
  const { disclosure: _, ...session } = await readSession(
    transcript(
      request("a", "password=private-one password=private-two for a@example.org"),
      finish("a", "Done"),
    ),
  );

  expect(session).toEqual({
    source: {
      type: "codex",
      externalId: sessionId,
      importerVersion: "2",
      redactionVersion: "25",
      records: [
        {
          kind: "request",
          turn: 1,
          line: 2,
          text: "password=[REDACTED] password=[REDACTED] for [REDACTED]",
          redactions: [
            { category: "credential", reason: "Credential in context" },
            { category: "email", reason: "Email address" },
          ],
        },
        { kind: "agent", turn: 1, line: 3, phase: "final", text: "Done" },
      ],
    },
    completedTurns: 1,
    omittedTurns: [],
    pendingTurns: [],
  });
});

test("a credential split across parts of a message is masked", async () => {
  const parts = ["pass", "word=demo", "_shadow", "\nRetry"].map(textBlock);

  const [message] = await readRecords(says(...parts), finish("a", "Done"));

  expect(message).toMatchObject({ text: "password=[REDACTED]\nRetry" });
});

test.for(["", "\n"])(
  "a credential in the part after its label is masked when the label ends with %j",
  async (ending) => {
    const label = `my password=${ending}`;

    const [message] = await readRecords(
      says(textBlock(label), textBlock("private-password")),
      finish("a", "Done"),
    );

    expect(message).toMatchObject({ text: `${label}[REDACTED]` });
  },
);

test("a private key is masked across text blocks, even with an image between them", async () => {
  const image = { type: "image", data: "private" };
  const result = {
    content: [
      textBlock("Failed to load\n-----BEGIN OPENSSH PRIVATE KEY-----"),
      textBlock("first-sentinel"),
      image,
      textBlock("second-sentinel\n-----END OPENSSH PRIVATE KEY-----\nRetry"),
    ],
  };

  const [, feedback] = await readDuringTurn(item("a", call("sign", result)));

  expect(feedback).toMatchObject({
    payloadJson: JSON.stringify({
      content: [
        textBlock("Failed to load\n[REDACTED]"),
        textBlock("[REDACTED]"),
        { ...image, data: "[non-text content omitted]" },
        textBlock("[REDACTED]\nRetry"),
      ],
    }),
  });
});

test("a field that can't be inspected is omitted", async () => {
  const { source } = await readSession(
    transcript(request("a", "private-unscanned"), finish("a", "Done")),
    async (text) => [{ kind: "uninspectable", start: 0, end: text.length }],
  );

  expect(source.records).toMatchObject([
    { text: "[OMITTED]", redactions: [{ category: "omission", reason: "Incomplete inspection" }] },
    { text: "[OMITTED]" },
  ]);
});

test("the scanner sees only what could be imported", async () => {
  const scanned: string[] = [];
  const result = {
    content: [{ type: "image", data: "private-image" }],
    structuredContent: { blob: "private-blob" },
    _meta: { hidden: "private-meta" },
  };

  await readSession(
    transcript(
      request("a", "private-interrupted"),
      abort("a"),
      request("b", "Go"),
      item("b", call("lookup", result)),
      finish("b", "Done"),
      request("c", "private-pending"),
    ),
    async (text) => {
      scanned.push(text);
      return [];
    },
  );

  expect(scanned).toEqual(expect.arrayContaining(["Go", "lookup", "Done"]));
  expect(scanned.join(" ")).not.toContain("private-");
});

test("a scanner failure stops the import without quoting the error", async () => {
  const session = transcript(request("a", "Go"), finish("a", "Done"));

  const reading = readSession(session, async () => {
    throw new ScannerError("private-error");
  });

  await expect(reading).rejects.toThrow(new SessionRefused({ reason: { _tag: "ScannerFailed" } }));
});

test("a bug during masking isn't blamed on the scanner", async () => {
  const session = transcript(request("a", "Go"), finish("a", "Done"));
  const invalidRange = { kind: "provider", confidence: "high", start: 0, end: 99 } as const;

  await expect(readSession(session, async () => [invalidRange])).rejects.toThrow(RangeError);
});
