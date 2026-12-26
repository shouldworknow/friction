import { randomUUID } from "node:crypto";
import { Schema } from "effect";
import { beforeAll, expect, test } from "vite-plus/test";
import { prepareScanner } from "@friction/ingestion/testing";
import { sessionId, transcript } from "../../testing/imports.ts";
import { openWorkspace } from "../../testing/reader.ts";
import { refs } from "../../testing/records.ts";

const longRequest = "Which tickets block the release? ".repeat(10).trim();
const turns = 60;

let read: Awaited<ReturnType<typeof openWorkspace>>["readRecords"];
let brief: string;
let wordy: string;

beforeAll(async () => {
  await prepareScanner();
  const workspace = await openWorkspace();
  read = workspace.readRecords;
  const session = (request: string) =>
    workspace.importSession(
      transcript(...Array<string>(turns).fill(request)).replace(sessionId, randomUUID()),
    );
  brief = await session("Hi");
  wordy = await session(longRequest);

  return () => workspace[Symbol.asyncDispose]();
}, 90_000);

const nextOffset = (page: unknown) =>
  Schema.decodeUnknownSync(Schema.Struct({ nextOffset: Schema.NullOr(Schema.Int) }))(page)
    .nextOffset;

const everyRef = (id: string) =>
  Array.from({ length: 2 * turns }, (_, index) => `${id}.R${index + 1}`);

test("an overview page holds twenty Records", async () => {
  const page = await read({ sourceIds: [brief] });

  expect(refs(page)).toHaveLength(20);
  expect(page).toMatchObject({ total: 120, nextOffset: 20 });
});

test("a compact page holds up to a hundred Records", async () => {
  const page = await read({ sourceIds: [brief], view: "compact" });

  expect(refs(page)).toEqual(everyRef(brief).slice(0, 100));
  expect(page).toMatchObject({ total: 120, nextOffset: 100 });
});

test("a compact Record keeps the start of long content and says it was shortened", async () => {
  const page = await read({ refs: [`${wordy}.R1`], view: "compact" });

  expect(page).toMatchObject({
    records: [{ content: `${longRequest.slice(0, 199)}…`, shortened: true }],
  });
});

test("a compact page ends early rather than grow too long, and nextOffset continues", async () => {
  const pages = [];
  let offset: number | null = 0;
  while (offset !== null) {
    const page = await read({ sourceIds: [wordy], view: "compact", offset });
    pages.push(page);
    offset = nextOffset(page);
  }

  expect(pages.length).toBeGreaterThan(1);
  expect(pages.map((page) => Buffer.byteLength(JSON.stringify(page)) < 17_000)).not.toContain(
    false,
  );
  expect(refs(pages[0]).length).toBeGreaterThan(20);
  expect(pages.flatMap(refs)).toEqual(everyRef(wordy));
});
