import { expect, test } from "vite-plus/test";
import { indexRecords } from "../core/records.ts";

const action = {
  sourceId: "first",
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

test("selection requires each requested Source, even when the catalog contains as many other Sources", () => {
  expect(indexRecords([action, feedback], ["other"])).toBeUndefined();
});

test("Feedback cannot borrow an Action from a different Source at the same position", () => {
  expect(indexRecords([action, { ...feedback, sourceId: "second" }])).toBeUndefined();
});
