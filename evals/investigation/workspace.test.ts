import { expect, test } from "vite-plus/test";
import { cases } from "./cases.ts";
import { openWorkspace } from "./workspace.ts";

test("the transcripts are the full saved Records visible to the investigator", async () => {
  await using workspace = await openWorkspace(cases.flatMap((c) => c.transcripts));
  const { records, skill } = workspace;
  expect(new Set(records.map(({ sourceId }) => sourceId)).size).toBe(12);
  expect(records).toHaveLength(93);
  expect(records.filter((record) => record.kind === "request")).toHaveLength(14);
  expect(records.filter((record) => record.kind === "omission")).toMatchObject([{ position: 5 }]);
  expect(records.find((r) => r.content.includes("OPS-224 unchanged"))).toMatchObject({
    position: 3,
    kind: "feedback",
  });
  expect(skill).toContain("name: friction-investigate");
  for (const record of records) {
    expect(record.ref).toBe(record.sourceId + ".R" + record.position);
    expect(record).not.toHaveProperty("nextContentOffset");
  }
}, 90_000);
