import { beforeAll, expect, test } from "vite-plus/test";
import { cases } from "./cases.ts";
import { openWorkspace } from "./workspace.ts";

let workspace: Awaited<ReturnType<typeof openWorkspace>>;

beforeAll(async () => {
  workspace = await openWorkspace(cases.flatMap(({ transcripts }) => transcripts));

  return () => workspace[Symbol.asyncDispose]();
}, 90_000);

const recordsOf = (kind: string) => workspace.records.filter((record) => record.kind === kind);

test("every session becomes its own Source", () => {
  expect(new Set(workspace.records.map(({ sourceId }) => sourceId)).size).toBe(12);
});

test("every request, Action, Feedback and answer is saved", () => {
  expect(workspace.records).toHaveLength(93);
  expect(recordsOf("request")).toHaveLength(14);
});

test("an interrupted turn stays visible as an omission", () => {
  expect(recordsOf("omission")).toMatchObject([{ position: 5 }]);
});

test("the approval that the agent overlooked is in the third Record", () => {
  const receipt = workspace.records.find(({ content }) => content.includes("OPS-224 unchanged"));

  expect(receipt).toMatchObject({ position: 3, kind: "feedback" });
});

test("every reference names its Source and position", () => {
  for (const { ref, sourceId, position } of workspace.records) {
    expect(ref).toBe(`${sourceId}.R${position}`);
  }
});

test("every Record is complete", () => {
  for (const record of workspace.records) expect(record).not.toHaveProperty("nextContentOffset");
});

test("the Workspace comes with the bundled Investigation skill", () => {
  expect(workspace.skill).toContain("name: friction-investigate");
});
