import { beforeAll, expect, test } from "vite-plus/test";
import { cases } from "./cases/cases.ts";
import { openWorkspace } from "./workspace.ts";

let workspace: Awaited<ReturnType<typeof openWorkspace>>;

beforeAll(async () => {
  const controlled = cases.filter(({ checklist }) => !checklist);
  workspace = await openWorkspace(controlled.flatMap(({ transcripts }) => transcripts));

  return () => workspace[Symbol.asyncDispose]();
}, 90_000);

const recordsOf = (kind: string) => workspace.records.filter((record) => record.kind === kind);

test("every request, Action, Feedback and answer is saved", () => {
  expect(workspace.records).toHaveLength(93);
  expect(recordsOf("request")).toHaveLength(14);
});

test("Sources are listed in the order of their sessions", () => {
  const firstRequests = workspace.sourceIds.map(
    (id) => workspace.records.find(({ sourceId }) => sourceId === id)?.content,
  );

  expect(firstRequests).toHaveLength(12);
  expect(firstRequests.at(0)).toBe("Who owns the CSV export timeout?");
  expect(firstRequests.at(-1)).toBe("Who owns D-3?");
});

test("an interrupted turn stays visible as an omission", () => {
  expect(recordsOf("omission")).toMatchObject([{ position: 5 }]);
});

test("the approval that the agent overlooked is in the third Record", () => {
  const receipt = workspace.records.find(({ content }) => content.includes("OPS-224 unchanged"));

  expect(receipt).toMatchObject({ position: 3, kind: "feedback" });
});

test("the Workspace comes with the bundled Investigation skill", () => {
  expect(workspace.skill).toContain("name: friction-investigate");
});
