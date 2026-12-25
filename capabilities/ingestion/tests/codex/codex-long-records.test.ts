import { expect, test } from "vite-plus/test";
import { readDuringTurn, readRecords } from "../../testing/codex-records.ts";
import { call, finish, found, item, request } from "../../testing/codex-session.ts";

const mebibyte = 1024 * 1024;
const storedLimit = 4 * mebibyte;
const longText = ".".repeat(storedLimit + 1);

const shortened = (text: string) => text.slice(0, mebibyte);
const shortenedPayload = (json: string) =>
  JSON.stringify({ truncated: true, preview: shortened(json) });

test("a long message keeps its first mebibyte and says how long it was", async () => {
  const [message] = await readRecords(request("a", longText), finish("a", "Done"));

  expect(message).toEqual({
    kind: "request",
    turn: 1,
    line: 2,
    text: shortened(longText),
    originalBytes: longText.length,
    truncated: true,
  });
});

test("shortening never cuts a character in half", async () => {
  const train = "🚆";
  const text = `.${train.repeat(mebibyte)}`;

  const [message] = await readRecords(request("a", text), finish("a", "Done"));

  expect(message).toMatchObject({ text: `.${train.repeat(mebibyte / 4 - 1)}` });
});

test("long arguments keep a masked preview in valid JSON", async () => {
  const args = { token: "private-test", query: longText };

  const [action] = await readDuringTurn(item("a", { ...call("files", found), arguments: args }));

  expect(action).toMatchObject({
    truncated: true,
    originalBytes: JSON.stringify(args).length,
    payloadJson: shortenedPayload(JSON.stringify({ ...args, token: "[REDACTED]" })),
  });
});

test("long Feedback keeps a masked preview in valid JSON", async () => {
  const result = { structuredContent: { token: "private-test", log: longText } };

  const [, feedback] = await readDuringTurn(item("a", call("files", result)));

  expect(feedback).toMatchObject({
    truncated: true,
    originalBytes: JSON.stringify(result).length,
    payloadJson: shortenedPayload(JSON.stringify(result).replace("private-test", "[REDACTED]")),
  });
});

test("a credential in the part that's cut off still masks its copies", async () => {
  const [message] = await readRecords(
    request("a", `Retry demo_tide\n${longText} password=demo_tide`),
    finish("a", "Done"),
  );

  expect(message).toMatchObject({ text: shortened(`Retry [REDACTED]\n${longText}`) });
});

test("a message that masking makes too long is shortened", async () => {
  const rest = ".".repeat(storedLimit - 27);

  const [message] = await readRecords(
    request("a", `authentication=X\n${rest}`),
    finish("a", "Done"),
  );

  expect(message).toMatchObject({
    truncated: true,
    text: shortened(`authentication=[REDACTED]\n${rest}`),
  });
});

test("a message that masking makes short enough is kept whole", async () => {
  const rest = ".".repeat(storedLimit - 60);

  const [message] = await readRecords(
    request("a", `authentication=${"q".repeat(100)}\n${rest}`),
    finish("a", "Done"),
  );

  expect(message).not.toHaveProperty("truncated");
  expect(message).toMatchObject({ text: `authentication=[REDACTED]\n${rest}` });
});
