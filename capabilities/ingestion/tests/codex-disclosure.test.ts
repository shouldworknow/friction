import { hash } from "node:crypto";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as Result from "effect/Result";
import { beforeAll, expect, test } from "vite-plus/test";
import { openKingfisher } from "../integrations/kingfisher.ts";
import { prepareCodexImport } from "../operations/codex/index.ts";
import { DisclosureCheck } from "../operations/redaction/index.ts";
import { readSession } from "../testing/codex-records.ts";
import { call, finish, found, item, request, transcript } from "../testing/codex-session.ts";

let scanner: Awaited<ReturnType<typeof openKingfisher>>;

beforeAll(async () => {
  scanner = await openKingfisher();
  return () => scanner[Symbol.asyncDispose]();
}, 90_000);

const echo = "Retry demo_tide after 30s";
const firstTurn = [request("one", echo), finish("one", "OK")];

async function importSession(events: unknown[], disclosure: DisclosureCheck) {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
  const path = join(data.path, "export.jsonl");
  writeFileSync(path, transcript(...events));
  const prepared = await prepareCodexImport({ type: "file", path }, scanner.detect, disclosure);
  return Result.getOrThrow(prepared).source.records;
}

test("a value that nothing identifies as a credential is saved without a warning", async () => {
  using disclosure = new DisclosureCheck();

  const [message] = await importSession(firstTurn, disclosure);

  expect(message).toMatchObject({ text: echo });
  expect(await disclosure.matches(echo, false)).toBe(false);
});

test.for([
  {
    place: "a list after its label",
    events: [request("two", '**Password:** ["demo_tide"]')],
    masked: [{ text: "**Password:** [REDACTED]" }],
  },
  {
    place: "a header of a command",
    events: [request("two", 'curl -H "X-API-Key: demo_tide" https://example.invalid')],
    masked: [{ text: 'curl -H "X-API-Key: [REDACTED]" https://example.invalid' }],
  },
  {
    place: "an argument holding a list",
    events: [
      request("two", "Retry"),
      item("two", { ...call("login", found), arguments: { password: '["demo_tide"]\n' } }),
    ],
    masked: [{ text: "Retry" }, { payloadJson: '{"password":"[REDACTED]"}' }, { kind: "feedback" }],
  },
])(
  "a credential that a later turn reveals in $place is masked in earlier Records and reported as disclosed",
  async ({ events, masked }) => {
    using disclosure = new DisclosureCheck();

    const records = await importSession(
      [...firstTurn, ...events, finish("two", "Done")],
      disclosure,
    );

    expect(records).toMatchObject([
      { text: "Retry [REDACTED] after 30s" },
      { text: "OK" },
      ...masked,
      { text: "Done" },
    ]);
    expect(await disclosure.matches(echo, false)).toBe(true);
  },
);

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
