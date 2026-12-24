import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { expect, test } from "vite-plus/test";
import { scanSessions } from "../testing/redaction-benchmark/scan.ts";
import { redactSpans } from "../core/redaction/engine.ts";
import { openKingfisher } from "../integrations/kingfisher.ts";

async function mask(scanner: Awaited<ReturnType<typeof openKingfisher>>, text: string) {
  return redactSpans(text, await scanner.detect(text));
}

// Fictional provider shape, constructed locally. Never validate it.
const token =
  "ghp_" +
  hash("sha256", "friction synthetic token", "base64")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 36);

test("scans offline and masks every occurrence in the original UTF-16 field", async () => {
  await using scanner = await openKingfisher();
  const prefix = "🪁 Résumé 中文 — ";
  const text = prefix + token + "\nretry " + token + "!";
  const result = await mask(scanner, text);
  expect(result.preview).toBe(prefix + "[REDACTED]\nretry [REDACTED]!");
  expect(result.redactions.map((r) => text.slice(r.start, r.end))).toEqual([token, token]);
  expect(JSON.stringify(result)).not.toContain(token);
  expect((await mask(scanner, text)).preview).toBe(result.preview);
}, 90000);

test("keeps a medium-confidence provider finding private and respects stronger contextual evidence", async () => {
  await using scanner = await openKingfisher();
  const value = "DEMO_Light24SAMPLE";
  const input = "https://dev-user:" + value + "@demo.invalid/resource";
  const start = input.indexOf(value),
    end = start + value.length;
  const result = await mask(scanner, input);
  expect(result.redactions).toEqual([
    { start, end, category: "credential", possible: true, reason: "Possible provider credential" },
  ]);
  expect(result.preview).toBe(input.replace(value, "[REDACTED]"));
  expect(JSON.stringify(result)).not.toContain(value);
  const masked = redactSpans(input, [
    { kind: "credential", start, end },
    ...(await scanner.detect(input)),
  ]);
  expect(masked.redactions).toEqual([
    { start, end, category: "credential", reason: "Credential in context" },
  ]);
  expect(masked.preview).toBe(input.replace(value, "[REDACTED]"));
}, 90000);

test("omits a field exceeding the byte limit, then scans the next field", async () => {
  await using scanner = await openKingfisher({ maxInputBytes: token.length });
  const omitted = await mask(scanner, "🪁".repeat(12));
  expect(omitted.preview).toBe("[OMITTED]");
  expect(omitted.redactions[0]?.category).toBe("omission");
  expect((await mask(scanner, token)).preview).toBe("[REDACTED]");
}, 90000);

test("a failed scanner cannot return unchecked content or expose SDK details", async () => {
  const scanner = await openKingfisher();
  await scanner[Symbol.asyncDispose]();
  await expect(scanner.detect(token)).rejects.toThrow(/^Credential scan failed$/);
}, 90000);

test("session redaction masks MCP values and reports safe escaped field paths", async () => {
  const suspect = "DEMO_Light24SAMPLE";
  const url = "https://dev-user:" + suspect + "@demo.invalid/resource";
  const input =
    '{"content":[{"type":"text","text":"🪁 ' +
    token +
    '"}],"structuredContent":{"id":9007199254740993,"a/b~":"' +
    url +
    '"}}';
  const { version, results } = await scanSessions([
    [
      { kind: "result", input },
      { kind: "text", input: token },
    ],
  ]);
  expect(version).toContain("Kingfisher 1.1.3");
  const result = results[0]?.[0];
  assert.ok(result);
  expect(results[0]?.[1]?.output).toBe("[REDACTED]");
  expect(result.output).toBe(
    input.replace(token, "[REDACTED]").replace("dev-user:" + suspect, "[REDACTED]"),
  );
  expect(result.detection.possible).toEqual([]);
  expect(result.detection.metadata).toContainEqual({
    at: "/structuredContent/a~1b~0",
    start: 8,
    end: 35,
    category: "credential",
    reason: "Credential in context",
  });
  expect(JSON.stringify(result.detection)).not.toContain(token);
  expect(JSON.stringify(result.detection)).not.toContain(suspect);
}, 90000);

test("transcript comments cannot suppress offline detection", async () => {
  await using scanner = await openKingfisher();
  const suffix = " # kingfisher:ignore";
  const field = await mask(scanner, token + suffix);
  expect(field.preview).toBe("[REDACTED]" + suffix);
}, 90000);

test("recognizes provider values next to sentence punctuation without changing the prose", async () => {
  await using scanner = await openKingfisher();
  const value = "npm_" + token.slice(4);
  const input = "☕ " + value + ",retry " + token + " or " + value + "... " + value + "]";
  const result = await mask(scanner, input);
  expect(result.preview).toBe("☕ [REDACTED],retry [REDACTED] or [REDACTED]... [REDACTED]]");
  expect(result.redactions.map((r) => input.slice(r.start, r.end))).toEqual([
    value,
    token,
    value,
    value,
  ]);
}, 90000);
