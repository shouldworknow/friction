import { Result } from "effect";
import { expect, test } from "vite-plus/test";
import { SourcesUnavailable, UnreadableRecord } from "./errors.ts";
import { parseRequest } from "./read-request.ts";
import { indexRecords } from "./records.ts";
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
