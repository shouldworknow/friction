import { Result } from "effect";
import { expect, test } from "vite-plus/test";
import { SourcesUnavailable, UnreadableRecord } from "./errors.ts";
import { parseRequest } from "./read-request.ts";
import { indexRecords, knownNames } from "./records.ts";
import { SourceId } from "./source.ts";

const first = SourceId.make("src_00000000-0000-4000-8000-000000000001");
const second = SourceId.make("src_00000000-0000-4000-8000-000000000002");

const action = {
  sourceId: first,
  position: 1,
  turn: 1,
  kind: "action",
  server: "harbor",
  tool: "plan",
  actionPosition: null,
  status: null,
} as const;
const feedback = {
  ...action,
  position: 2,
  kind: "feedback",
  server: null,
  tool: null,
  actionPosition: 1,
  status: "completed",
} as const;

const unavailable = Result.fail(new SourcesUnavailable());
const unreadable = Result.fail(new UnreadableRecord());

test("selection requires each requested Source, even when the catalog contains as many other Sources", () => {
  expect(indexRecords([action, feedback], [second])).toEqual(unavailable);
});

test("Feedback cannot borrow an Action from a different Source at the same position", () => {
  expect(indexRecords([action, { ...feedback, sourceId: second }])).toEqual(unreadable);
});

test("MCP citations reject positions that the CLI cannot represent exactly", () => {
  const ref = "src_0ea2a176-c725-43fc-9d79-eab51264b182.R9007199254740993";
  expect(parseRequest({ refs: [ref] })).toEqual(Result.fail(expect.stringMatching(/Record ref/)));
});

test("cited interactions keep their original positions when unrelated Records are skipped", () => {
  const cited = Result.getOrThrow(
    indexRecords([
      { ...action, position: 42 },
      { ...feedback, actionPosition: 42, position: 46 },
    ]),
  );
  expect(cited).toMatchObject([
    { ref: `${first}.R42`, counterpartRef: `${first}.R46`, status: "completed" },
    { ref: `${first}.R46`, counterpartRef: `${first}.R42`, tool: "plan" },
  ]);
});

const call = (position: number, server: string, tool: string) => [
  { ...action, position, server, tool },
  { ...feedback, position: position + 1, actionPosition: position },
];
const recorded = Result.getOrThrow(
  indexRecords([
    ...call(1, "harbor", "plan"),
    ...call(3, "harbor", "find"),
    ...call(5, "github", "issue"),
    ...call(7, "harbor", "find"),
  ]),
);

test("a server that no Record names comes with the servers that were recorded", () => {
  expect(knownNames(recorded, { server: "Harbor" })).toEqual({
    knownServers: ["github", "harbor"],
  });
});

test("a tool that no Record names comes with the tools that were recorded", () => {
  expect(knownNames(recorded, { tool: "plans" })).toEqual({
    knownTools: ["find", "issue", "plan"],
  });
});

test("a tool recorded only on another server comes with the tools of the chosen server", () => {
  expect(knownNames(recorded, { server: "github", tool: "plan" })).toEqual({
    knownTools: ["issue"],
  });
});

test("an unrecorded server is named before its tool", () => {
  expect(knownNames(recorded, { server: "gitlab", tool: "plans" })).toEqual({
    knownServers: ["github", "harbor"],
  });
});

test("names that were recorded need no list, whatever else the filter leaves out", () => {
  expect(knownNames(recorded, { server: "github", tool: "issue", status: "failed" })).toEqual({});
  expect(knownNames(recorded, { kinds: ["request"] })).toEqual({});
});
