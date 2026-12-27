import { expect, test } from "vite-plus/test";
import { readDuringTurn, readRecords } from "../../testing/codex-records.ts";
import { call, finish, found, item, request } from "../../testing/codex-session.ts";

const omitted = "[non-text content omitted]";
const textBlock = (text: string) => ({ type: "text", text });

async function readFeedback(result: object) {
  const [, feedback] = await readDuringTurn(item("a", call("find", result)));
  return feedback;
}

async function readArguments(args: object) {
  const [action] = await readDuringTurn(item("a", { ...call("find", found), arguments: args }));
  return action;
}

test("an image attached to a message is marked where it was", async () => {
  const content = [
    textBlock("Look at"),
    { type: "image", url: "private-image" },
    textBlock("this"),
  ];

  const [message] = await readRecords(
    item("a", { type: "UserMessage", content }),
    finish("a", "Done"),
  );

  expect(message).toMatchObject({ text: `Look at\n${omitted}\nthis` });
});

test.for([
  {
    block: "an image",
    content: { type: "image", data: "private", mimeType: "image/png" },
    kept: { type: "image", data: omitted, mimeType: "image/png" },
  },
  {
    block: "audio",
    content: { type: "Audio", data: "private" },
    kept: { type: "Audio", data: omitted },
  },
  {
    block: "a type that MCP doesn't define",
    content: { type: "video", opaque: "private" },
    kept: { type: "video", data: omitted },
  },
  { block: "a block without a type", content: { data: "private" }, kept: omitted },
  { block: "a block that isn't an object", content: "private", kept: omitted },
  {
    block: "a binary resource",
    content: { type: "resource", resource: { blob: "private", uri: "file:///tmp/item" } },
    kept: { type: "resource", resource: { blob: omitted, uri: "file:///tmp/item" } },
  },
])("$block is omitted from a result, and the text around it stays", async ({ content, kept }) => {
  const [before, after] = [textBlock("Warning"), textBlock("Retry")];

  const feedback = await readFeedback({ content: [before, content, after] });

  expect(feedback).toMatchObject({
    payloadJson: JSON.stringify({ content: [before, kept, after] }),
  });
});

test("a text resource is kept", async () => {
  const result = { content: [{ type: "resource", resource: { text: "help" } }] };

  expect(await readFeedback(result)).toMatchObject({ payloadJson: JSON.stringify(result) });
});

test("attachments inside structured content are omitted", async () => {
  const blocks = [
    { type: "image", data: "private" },
    { type: "audio", data: "private" },
    textBlock("Preview data:image/png;base64,private"),
  ];

  const feedback = await readFeedback({ structuredContent: { blocks } });

  expect(feedback).toMatchObject({
    payloadJson: JSON.stringify({
      structuredContent: {
        blocks: [
          { type: "image", data: omitted },
          { type: "audio", data: omitted },
          textBlock(`Preview ${omitted}`),
        ],
      },
    }),
  });
});

test("metadata for the client is masked at every level of a result", async () => {
  const metadata = { _meta: { session: "private" } };

  const feedback = await readFeedback({
    content: [{ ...textBlock("Warning"), ...metadata }],
    structuredContent: { count: 1, ...metadata },
  });

  expect(feedback).toMatchObject({
    payloadJson: JSON.stringify({
      content: [{ ...textBlock("Warning"), _meta: "[REDACTED]" }],
      structuredContent: { count: 1, _meta: "[REDACTED]" },
    }),
  });
});

test("private fields are left out of JSON inside a message", async () => {
  const body = { _meta: { info: "private" }, blob: "private", title: "ok" };

  const [message] = await readRecords(
    request("a", `body ${JSON.stringify(body)}`),
    finish("a", "Done"),
  );

  expect(JSON.stringify(message)).toContain("title");
  expect(JSON.stringify(message)).not.toContain("private");
});

test.for([
  { label: "blob", described: "an attachment", marker: omitted },
  { label: "_meta", described: "metadata", marker: "[REDACTED]" },
])("$described is left out when another field names it", async ({ label, marker }) => {
  const named = {
    byName: { name: label, value: { part: "private" } },
    byKey: { key: label, value: 7 },
    byEither: { name: "city", key: label, value: "private" },
    other: { name: "city", value: "Oslo" },
  };
  const kept = {
    byName: { name: label, value: marker },
    byKey: { key: label, value: marker },
    byEither: { name: "city", key: label, value: marker },
    other: { name: "city", value: "Oslo" },
  };

  expect(await readArguments(named)).toMatchObject({ payloadJson: JSON.stringify(kept) });
  expect(await readFeedback({ structuredContent: named })).toMatchObject({
    payloadJson: JSON.stringify({ structuredContent: kept }),
  });
});

test("data is left out when another field names it, but only beside a media type", async () => {
  const image = { type: "image", name: "data", value: "private" };
  const table = { type: "table", name: "data", value: "3 rows" };

  expect(await readArguments({ image, table })).toMatchObject({
    payloadJson: JSON.stringify({ image: { ...image, value: omitted }, table }),
  });
});

test("a credential in a value that another field names is reported, and still masks its copies", async () => {
  const records = await readRecords(
    request("a", "retry demo_canary"),
    item("a", {
      ...call("find", found),
      arguments: { name: "_meta", value: { password: "demo_canary" } },
    }),
    finish("a", "Done"),
  );

  expect(records.slice(0, 2)).toMatchObject([
    { text: "retry [REDACTED]" },
    {
      payloadJson: JSON.stringify({ name: "_meta", value: "[REDACTED]" }),
      redactions: [{ category: "credential", reason: "Credential in context" }],
    },
  ]);
});

test("binary content inside a credential field is masked as part of the credential", async () => {
  const action = await readArguments({ credentials: { base64: "private" } });

  expect(action).toMatchObject({
    payloadJson: JSON.stringify({ credentials: { base64: "[REDACTED]" } }),
    redactions: [{ category: "credential", reason: "Credential in context" }],
  });
});

const invoice = { data: "sample", content: [{ type: "invoice", total: 25, blob: "private" }] };
const keptInvoice = { data: "sample", content: [{ type: "invoice", total: 25, blob: omitted }] };

test("arguments that only resemble MCP content lose nothing but binary fields", async () => {
  expect(await readArguments(invoice)).toMatchObject({ payloadJson: JSON.stringify(keptInvoice) });
});

test("structured content that only resembles MCP content loses nothing but binary fields", async () => {
  expect(await readFeedback({ structuredContent: invoice })).toMatchObject({
    payloadJson: JSON.stringify({ structuredContent: keptInvoice }),
  });
});

test("the size of Feedback includes what was omitted", async () => {
  const result = { content: [{ type: "image", data: "private".repeat(100) }] };

  expect(await readFeedback(result)).toMatchObject({
    originalBytes: Buffer.byteLength(JSON.stringify(result)),
  });
});

const malformed = "📝\0\ud800";
const repaired = "📝\uFFFD\uFFFD";

test("characters that can't be stored are replaced in messages and arguments", async () => {
  const records = await readRecords(
    request("a", malformed),
    item("a", { ...call("find", found), arguments: { [malformed]: malformed } }),
    finish("a", "Done"),
  );

  expect(records.slice(0, 2)).toMatchObject([
    { text: repaired },
    { payloadJson: JSON.stringify({ [repaired]: repaired }) },
  ]);
});

test("arguments whose names become the same are all kept", async () => {
  const action = await readArguments({ [malformed]: 1, [repaired]: 2 });

  expect(action).toMatchObject({
    payloadJson: JSON.stringify({ [repaired]: 1, [`${repaired} 2`]: 2 }),
  });
});

test("a credential is masked under a name with characters that can't be stored", async () => {
  const action = await readArguments({
    "password\uFFFD": "private-pass-1",
    "password\0": "private-pass-2",
  });

  expect(action).toMatchObject({
    payloadJson: JSON.stringify({
      "password\uFFFD": "[REDACTED]",
      "password\uFFFD 2": "[REDACTED]",
    }),
  });
});

test("a data URL used as a name is omitted, but its value is kept", async () => {
  const action = await readArguments({ "data:image/png;base64,private": 3 });

  expect(action).toMatchObject({ payloadJson: JSON.stringify({ [omitted]: 3 }) });
});

test("a credential in an omitted name still masks earlier copies", async () => {
  const name = "data:text/plain;password=demo_canary;base64,QQ==";

  const records = await readRecords(
    request("a", "retry demo_canary"),
    item("a", { ...call("find", found), arguments: { [name]: 1 } }),
    finish("a", "Done"),
  );

  expect(records.slice(0, 2)).toMatchObject([
    { text: "retry [REDACTED]" },
    { payloadJson: JSON.stringify({ [omitted]: 1 }) },
  ]);
});
