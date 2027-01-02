import { expect, test } from "vite-plus/test";
import { actionContent, feedbackContent } from "./content.ts";
import { captureRecords, type Action, type Feedback } from "./turn.ts";

const call = { server: "harbor", tool: "find", arguments: { query: "PRIVATE" } };
const action: Action = { line: 2, turn: 1, kind: "action", ...actionContent(call) };
const feedback: Feedback = {
  line: 3,
  turn: 1,
  kind: "feedback",
  action,
  ...feedbackContent({ result: { content: [] } }),
};

test("Feedback that comes before its Action is an error that doesn't quote the session", () => {
  const turn = { number: 1, line: 2, state: "complete" as const, records: [feedback, action] };

  expect(() => captureRecords([turn])).toThrow(/^Missing Action for Feedback\.$/);
});
