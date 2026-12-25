import { expect, test } from "vite-plus/test";
import { readDuringTurn, readRecords, readSession } from "../testing/codex-records.ts";
import {
  abort,
  call,
  finish,
  found,
  item,
  request,
  sessionId,
  transcript,
} from "../testing/codex-session.ts";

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
    finish("a", "Done"),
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
    { text: "Done" },
  ]);
});

test("a masked Record gives each reason once and nothing else about the value", async () => {
  const session = await readSession(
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
      redactionVersion: "15",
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

test("email addresses are masked in messages, servers and tools", async () => {
  const search = { ...call("Search two@example.org", found), server: "one@example.org" };

  const records = await readRecords(
    request("a", "Ask one+lead@example.org"),
    item("a", search),
    finish("a", "Done"),
  );

  expect(records.slice(0, 2)).toMatchObject([
    { text: "Ask [REDACTED]" },
    { server: "[REDACTED]", tool: "Search [REDACTED]" },
  ]);
});

test("arguments whose names look the same once masked are all kept", async () => {
  const search = {
    ...call("search", found),
    arguments: { "one@example.org": 1, "two@example.org": 2, "[REDACTED]": 3 },
  };

  const [action] = await readDuringTurn(item("a", search));

  expect(action).toMatchObject({
    payloadJson: '{"[REDACTED]":1,"[REDACTED] 2":2,"[REDACTED] 3":3}',
  });
});

test("home directories are masked in messages, arguments and errors", async () => {
  const open = {
    ...call("open", null),
    arguments: { source: "/home/user/.codex/log.jsonl" },
    status: "failed",
    error: { message: "Cannot open C:\\Users\\user\\plan.txt" },
  };

  const records = await readRecords(
    request("a", "Read /Users/user/plan"),
    item("a", open),
    finish("a", "Try ~/file instead"),
  );

  expect(records).toMatchObject([
    { text: "Read [REDACTED]" },
    { payloadJson: '{"source":"[REDACTED]"}' },
    { payloadJson: '{"message":"Cannot open [REDACTED]"}' },
    { text: "Try [REDACTED] instead" },
  ]);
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

test("a Bearer token on the line after its label is masked", async () => {
  const [message] = await readRecords(
    request("a", "Paste Bearer\nprivate_token\nand retry"),
    finish("a", "Done"),
  );

  expect(message).toMatchObject({ text: "Paste Bearer\n[REDACTED]\nand retry" });
});

test.for(["token=", "Bearer"])(
  "a credential in the text block after %s is masked, but not the blocks that follow",
  async (label) => {
    const [, feedback] = await readDuringTurn(
      item("a", call("check", resultWith(label, "private-password", "Payment plan Basic"))),
    );

    expect(feedback).toMatchObject({
      payloadJson: JSON.stringify(resultWith(label, "[REDACTED]", "Payment plan Basic")),
    });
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

test("a private key that never ends is masked up to the end of its result", async () => {
  const [, unfinished, , next] = await readDuringTurn(
    item("a", call("first", resultWith("-----BEGIN RSA PRIVATE KEY-----", "key-sentinel"))),
    item("a", call("second", resultWith("All good"))),
  );

  expect(unfinished).toMatchObject({
    payloadJson: JSON.stringify(resultWith("[REDACTED]", "[REDACTED]")),
  });
  expect(next).toMatchObject({ payloadJson: JSON.stringify(resultWith("All good")) });
});

const headers = [{ name: "Authorization", value: "header-sentinel" }];

test("a private key that begins inside JSON leaves the document readable and its headers masked", async () => {
  const opening = JSON.stringify({ headers, warning: "-----BEGIN PRIVATE KEY-----" });

  const [, feedback] = await readDuringTurn(
    item(
      "a",
      call("read", resultWith(opening, "key-sentinel", "-----END PRIVATE KEY-----", "Done")),
    ),
  );

  expect(feedback).toMatchObject({
    payloadJson: JSON.stringify(
      resultWith(
        '{"headers":[{"name":"Authorization","value":"[REDACTED]"}],"warning":"[REDACTED]"}',
        "[REDACTED]",
        "[REDACTED]",
        "Done",
      ),
    ),
  });
});

test("a private key that ends inside JSON masks the whole document", async () => {
  const closing = JSON.stringify({ end: "-----END PRIVATE KEY-----", headers });

  const [, feedback] = await readDuringTurn(
    item("a", call("read", resultWith("-----BEGIN PRIVATE KEY-----", closing, "Retry"))),
  );

  expect(feedback).toMatchObject({
    payloadJson: JSON.stringify(resultWith("[REDACTED]", "[REDACTED]", "Retry")),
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
    throw new Error("private-error");
  });

  await expect(reading).rejects.toThrow(
    /^Credential inspection failed\. Check the Kingfisher installation and retry\.$/,
  );
});
