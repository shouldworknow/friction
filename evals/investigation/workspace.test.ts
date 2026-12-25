import { expect, test } from "vite-plus/test";
import { cases } from "./cases.ts";
import { openWorkspace } from "./workspace.ts";

test("the transcripts are the full saved Records visible to the investigator", async () => {
  const controlled = cases.filter((c) => !c.checklist);
  await using workspace = await openWorkspace(controlled.flatMap((c) => c.transcripts));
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
  const firstRequests = workspace.sourceIds.map(
    (id) => records.find((record) => record.sourceId === id)?.content,
  );
  expect(firstRequests).toHaveLength(12);
  expect(firstRequests.at(0)).toBe("Who owns the CSV export timeout?");
  expect(firstRequests.at(-1)).toBe("Who owns D-3?");
  for (const record of records) {
    expect(record.ref).toBe(`${record.sourceId}.R${record.position}`);
    expect(record).not.toHaveProperty("nextContentOffset");
  }
}, 90_000);
