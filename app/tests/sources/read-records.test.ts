import { beforeAll, expect, test } from "vite-plus/test";
import { openWorkspace } from "../../testing/reader.ts";
import { transcript } from "../../testing/imports.ts";
import { prepareScanner } from "@friction/ingestion/testing";

beforeAll(prepareScanner, 90_000);

test("a Source found with list_sources opens by its ID", async () => {
  await using workspace = await openWorkspace();
  const id = await workspace.importSession(transcript("First request"));

  expect(await workspace.listSources()).toMatchObject({ sources: [{ id }] });
  expect(await workspace.readRecords({ sourceIds: [id] })).toMatchObject({
    total: 2,
    matchCount: 2,
    nextOffset: null,
    records: [
      {
        sourceId: id,
        ref: `${id}.R1`,
        turn: 1,
        position: 1,
        kind: "request",
        content: "First request",
        matched: true,
      },
      {
        sourceId: id,
        ref: `${id}.R2`,
        turn: 1,
        position: 2,
        kind: "agent",
        phase: "final",
        content: "Done",
        matched: true,
      },
    ],
  });
}, 20_000);

test("a connected agent sees turns saved since its last read", async () => {
  await using workspace = await openWorkspace();
  const id = await workspace.importSession(transcript("First request"));
  expect(await workspace.readRecords({ sourceIds: [id] })).toMatchObject({ total: 2 });

  await workspace.importSession(transcript("First request", "Follow up"));

  expect(await workspace.readRecords({ sourceIds: [id] })).toMatchObject({
    total: 4,
    records: [
      { ref: `${id}.R1` },
      { ref: `${id}.R2` },
      { ref: `${id}.R3`, turn: 2, content: "Follow up" },
      { ref: `${id}.R4` },
    ],
  });
}, 20_000);

test("only successful reads count as using the grant", async () => {
  await using workspace = await openWorkspace();
  const id = await workspace.importSession(transcript("First request"));

  await workspace.refusal({ refs: ["missing"] });
  await workspace.listRefusal({ from: "yesterday" });
  expect(await workspace.accessStatus()).toContain("Never");

  await workspace.readRecords({ refs: [`${id}.R9`] });
  expect(await workspace.accessStatus()).toMatch(/Last successful tool call \d{4}-/);
}, 20_000);
