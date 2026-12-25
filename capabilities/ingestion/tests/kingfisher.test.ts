import { hash } from "node:crypto";
import { beforeAll, expect, test } from "vite-plus/test";
import { redactSpans } from "../core/redaction/engine.ts";
import { openKingfisher } from "../integrations/kingfisher.ts";

type Scanner = Awaited<ReturnType<typeof openKingfisher>>;
let kingfisher: Scanner;

beforeAll(async () => {
  kingfisher = await openKingfisher();
  return () => kingfisher[Symbol.asyncDispose]();
}, 90_000);

async function mask(text: string, scanner: Scanner = kingfisher) {
  return redactSpans(text, await scanner.detect(text));
}

// Deriving these from a hash keeps anything that looks like a real credential out of the repository.
const characters = hash("sha256", "friction synthetic token", "base64")
  .replace(/[^a-zA-Z0-9]/g, "")
  .slice(0, 36);
const githubToken = `ghp_${characters}`;
const npmToken = `npm_${characters}`;

test("every occurrence is located in the original text, even after multibyte characters", async () => {
  const text = `🪁 Résumé 中文 — ${githubToken}\nretry ${githubToken}!`;

  const { preview, redactions } = await mask(text);

  expect(preview).toBe("🪁 Résumé 中文 — [REDACTED]\nretry [REDACTED]!");
  expect(redactions.map(({ start, end }) => text.slice(start, end))).toEqual([
    githubToken,
    githubToken,
  ]);
});

test("scanning the same text again gives the same result", async () => {
  const text = `retry ${githubToken}`;

  expect(await mask(text)).toEqual(await mask(text));
});

const password = "DEMO_Light24SAMPLE";
const url = `https://dev-user:${password}@demo.invalid/resource`;
const start = url.indexOf(password);
const end = start + password.length;

test("a match of medium confidence is masked as a possible credential", async () => {
  expect(await mask(url)).toEqual({
    preview: "https://dev-user:[REDACTED]@demo.invalid/resource",
    redactions: [
      {
        start,
        end,
        category: "credential",
        possible: true,
        reason: "Possible provider credential",
      },
    ],
  });
});

test("context that confirms a possible credential replaces the scanner's reason", async () => {
  const detections = await kingfisher.detect(url);

  const { redactions } = redactSpans(url, [{ kind: "credential", start, end }, ...detections]);

  expect(redactions).toEqual([
    { start, end, category: "credential", reason: "Credential in context" },
  ]);
});

test("a credential next to punctuation is masked, and the punctuation stays", async () => {
  const text = `☕ ${npmToken},retry ${githubToken} or ${npmToken}... ${npmToken}]`;

  const { preview } = await mask(text);

  expect(preview).toBe("☕ [REDACTED],retry [REDACTED] or [REDACTED]... [REDACTED]]");
});

test("a comment in the text can't hide a credential", async () => {
  const { preview } = await mask(`${githubToken} # kingfisher:ignore`);

  expect(preview).toBe("[REDACTED] # kingfisher:ignore");
});

test("a text over the size limit in bytes is omitted, and the next one is still scanned", async () => {
  await using scanner = await openKingfisher({ maxInputBytes: githubToken.length });

  const omitted = await mask("🪁".repeat(12), scanner);
  const next = await mask(githubToken, scanner);

  expect(omitted).toMatchObject({ preview: "[OMITTED]", redactions: [{ category: "omission" }] });
  expect(next.preview).toBe("[REDACTED]");
});

test("a failed scan is an error that says nothing about the text", async () => {
  const closed = await openKingfisher();
  await closed[Symbol.asyncDispose]();

  await expect(closed.detect(githubToken)).rejects.toThrow(/^Credential scan failed$/);
});
