import { hash } from "node:crypto";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as Result from "effect/Result";
import { beforeAll, expect, test } from "vite-plus/test";
import { openKingfisher } from "../../integrations/kingfisher.ts";
import { formats } from "../../operations/session/formats.ts";
import { prepareImport } from "../../operations/session/index.ts";
import { readSession } from "../../testing/codex-records.ts";
import { finish, request, transcript } from "../../testing/codex-session.ts";

let scanner: Awaited<ReturnType<typeof openKingfisher>>;

beforeAll(async () => {
  scanner = await openKingfisher();
  return () => scanner[Symbol.asyncDispose]();
}, 90_000);

const echo = "Retry demo_tide after 30s";
const firstTurn = [request("one", echo), finish("one", "OK")];

async function importSession(events: unknown[]) {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
  const path = join(data.path, "export.jsonl");
  writeFileSync(path, transcript(...events));
  const prepared = await prepareImport(formats.codex, { type: "file", path }, scanner.detect);
  const { source, disclosure } = Result.getOrThrow(prepared);
  return { records: source.records, disclosure };
}

test("a value that nothing identifies as a credential is saved without a warning", async () => {
  const { records, ...session } = await importSession(firstTurn);
  using disclosure = session.disclosure;

  expect(records[0]).toMatchObject({ text: echo });
  expect(await disclosure.matches(echo)).toBe(false);
});

test("a credential that a later turn reveals is masked in earlier Records and reported as disclosed", async () => {
  const reveal = 'curl -H "X-API-Key: demo_tide" https://example.invalid';

  const { records, ...session } = await importSession([
    ...firstTurn,
    request("two", reveal),
    finish("two", "Done"),
  ]);
  using disclosure = session.disclosure;

  expect(records).toMatchObject([
    { text: "Retry [REDACTED] after 30s" },
    { text: "OK" },
    { text: 'curl -H "X-API-Key: [REDACTED]" https://example.invalid' },
    { text: "Done" },
  ]);
  expect(await disclosure.matches(echo)).toBe(true);
});

test("sessions read at the same time don't share their credentials", async () => {
  const key = `AIza${hash("sha256", "fictional project", "base64url").slice(0, 35)}`;
  const unrecognizable = `${key}xyz`;
  const mention = [request("a", unrecognizable), finish("a", "Done")];
  const reveal = [request("b", key), finish("b", "Done")];

  const [identified, independent] = await Promise.all([
    readSession(transcript(...mention, ...reveal), scanner.detect),
    readSession(transcript(...mention), scanner.detect),
  ]);

  expect(identified.source.records[0]).toMatchObject({ text: "[REDACTED]xyz" });
  expect(independent.source.records[0]).toMatchObject({ text: unrecognizable });
});
