import { expect, test } from "vite-plus/test";
import { Schema } from "effect";
import { runTranscript } from "./transcripts.ts";

const base = { TASK: "Plan the cycle", FOLLOWUP: "How was it?" };
const handoff = { "R1.PLAN": "Here's the plan.", "R1.REF": "Fine." };

const Line = Schema.Struct({ type: Schema.String, payload: Schema.JsonObject });
const readLine = Schema.decodeUnknownSync(Schema.fromJsonString(Line));

const payloads = (records: Schema.JsonObject, run = 1) =>
  runTranscript(records, run)
    .split("\n")
    .map((line) => readLine(line).payload);

const hasFailed = Schema.is(Schema.Struct({ status: Schema.Literal("failed") }));
const sessionOf = (records: Schema.JsonObject, run: number) => payloads(records, run)[0]?.["id"];

test("a call that never reached Harbor is a failed one, with what the Actor was told", () => {
  const action = { id: "a1", name: "delete_cycle", params: "cycle-14" };
  const events = payloads({
    ...base,
    "R1.TURN1": { text: "", actions: [action], finish: "tool-calls" },
    "R1.STEP1": { ...action, intervention: "Unknown tool", isError: true },
    ...handoff,
  });

  const item = events.map((event) => event["item"]).find(hasFailed);
  // Codex records arguments only as an object.
  expect(item).toMatchObject({ tool: "delete_cycle", arguments: null });
  expect(item).toMatchObject({ error: { message: "Unknown tool" } });
});

const call = (id: string) => ({ id, name: "get_issue", params: { issueId: id } });
const part = (id: string) => ({ type: "tool-call", ...call(id) });
const step = (id: string) => ({ ...call(id), response: { content: [] }, isError: false });

test("what the Actor said and chose in one turn comes before the results, in order", () => {
  const events = payloads({
    ...base,
    "R1.TURN1": {
      parts: [{ type: "text", text: "Let me look." }, part("PLT-1"), part("PLT-2")],
      finish: "tool-calls",
    },
    "R1.STEP1": step("PLT-1"),
    "R1.STEP2": step("PLT-2"),
    "R1.TURN2": { parts: [{ type: "text", text: "Here's the plan." }], finish: "stop" },
    ...handoff,
  });

  const planning = events.filter((event) => event["turn_id"] === "plan");
  expect(planning.map(({ type }) => type)).toEqual([
    "item_completed",
    "item_completed",
    "item_started",
    "item_started",
    "item_completed",
    "item_completed",
    "task_complete",
  ]);
  expect(planning[1]).toMatchObject({
    item: { type: "AgentMessage", content: [{ text: "Let me look." }] },
  });
  expect(planning[4]).toMatchObject({ item: { arguments: { issueId: "PLT-1" } } });
});

test.each(["R1.TURN1", "R1.STEP1", "R1.L1-2"])("a %s in an unknown form is refused", (id) => {
  expect(() => payloads({ ...base, [id]: { somethingElse: true }, ...handoff })).toThrow(id);
});

test("a Run keeps its session ID, and no other Run has it", () => {
  const records = { ...base, ...handoff, "R2.PLAN": "Here's the plan.", "R2.REF": "Fine." };

  expect(sessionOf(records, 1)).toBe(sessionOf({ ...records }, 1));
  expect(sessionOf(records, 2)).not.toBe(sessionOf(records, 1));
  expect(sessionOf({ ...records, "R1.PLAN": "Another plan." }, 1)).not.toBe(sessionOf(records, 1));
});

test("an unfinished Run has no transcript", () => {
  expect(() => runTranscript({ ...base, "R1.STATUS": "interrupted" }, 1)).toThrow(/PLAN/);
});
