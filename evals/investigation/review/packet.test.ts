import { describe, expect, test } from "vite-plus/test";
import { conditions, type Condition } from "../conditions.ts";
import { checkAnswer, citations, packet } from "./packet.ts";
import { answeredTrial } from "./testing.ts";

const ref = "src_f05d53f2-4cfd-488e-b656-f5bce62e4e63.R1";
const records = [{ ref }] as const;
const saved = {
  records,
  question: "Which route?",
  expectations: ["Find the exception."],
  skill: "instructions",
};
const read = { tool: "read_records", status: "completed", arguments: {} };
const trials = conditions.map((condition, index) =>
  answeredTrial(condition, `answer ${index}`, [read]),
);

test("a position without its Source is not a citation", () => {
  expect(citations("Only R1.", records)).toEqual({ valid: 0, unknown: [] });
});

test("a repeated citation counts once", () => {
  expect(citations(`${ref} and ${ref}.`, records)).toEqual({ valid: 1, unknown: [] });
});

test("a reference to a Record outside the Workspace is unknown", () => {
  expect(citations(`${ref} and ${ref}0.`, records)).toEqual({ valid: 1, unknown: [`${ref}0`] });
});

test("reviewers see the question, Records and expectations", () => {
  const { blind } = packet(saved, [trials]);

  expect(blind).toMatchObject({
    records,
    question: saved.question,
    expectations: saved.expectations,
  });
});

test("reviewers can't see how an answer was produced", () => {
  const { blind } = packet(saved, [trials]);

  expect(JSON.stringify(blind)).not.toMatch(
    /instructions|read_records|input_tokens|transcript|files|skill|analyze|codex|examined/,
  );
});

test("the key connects each blind answer to its condition", () => {
  const { blind, key } = packet(saved, [trials]);

  const answers = key.map(({ label, condition }) => [condition, blind.answers[label]]);
  expect(Object.fromEntries(answers)).toEqual({
    transcript: "answer 0",
    files: "answer 1",
    mcp: "answer 2",
    skill: "answer 3",
    analyze: "answer 4",
  });
});

test("answers are labeled by group and position", () => {
  const { blind } = packet(saved, [trials, trials]);

  expect(Object.keys(blind.answers)).toEqual([
    "1A",
    "1B",
    "1C",
    "1D",
    "1E",
    "2A",
    "2B",
    "2C",
    "2D",
    "2E",
  ]);
});

test("a group without an answer for every condition is rejected", () => {
  expect(() => packet(saved, [trials.slice(1)])).toThrow("Incomplete condition group.");
});

test("the key counts every tool call but only completed reads", () => {
  const calls = [
    { tool: "read_records", status: "completed", arguments: {} },
    { tool: "read_records", status: "failed", arguments: {} },
    { tool: "list_sources", status: "completed", arguments: {} },
  ];

  const group = conditions.map((condition) => answeredTrial(condition, "answer", calls));
  const { key } = packet(saved, [group]);

  const counted = key.filter(({ condition }) => condition !== "analyze");
  expect(counted).toHaveLength(4);
  for (const entry of counted) expect(entry).toMatchObject({ tools: 3, reads: 1 });
});

// The analyze command returns Findings alone.
test("the key has no tool calls or usage for the analyze condition", () => {
  const { key } = packet(saved, [trials]);

  const analyzed = key.find(({ condition }) => condition === "analyze");
  expect(analyzed).toEqual({
    label: analyzed?.label,
    condition: "analyze",
    elapsedMs: 3,
    valid: 0,
    unknown: [],
  });
});

test("a group with two answers for one condition is rejected", () => {
  expect(() => packet(saved, [[...trials, ...trials.slice(0, 1)]])).toThrow(
    "Incomplete condition group.",
  );
});

describe("a checklist", () => {
  const sourceId = ref.slice(0, ref.lastIndexOf("."));
  const checklist = {
    facts: [
      { label: "slow sessions", anyOf: ["26", "twenty-six"] },
      { label: "pending issue", anyOf: ["OPS-527"] },
    ],
    sources: [{ label: "exceptions", sourceIds: [sourceId, "src_other"] }],
  };

  test.each([
    ["26 of 37 sessions", 1],
    ["Twenty-six sessions", 1],
    ["OPS-527 stayed unassigned", 1],
    ["OPS-527 was one of 26.", 2],
    ["126 calls, R26, 2.26 seconds, 26.5 calls and OPS-5270", 0],
  ])("counts a fact only when the answer states the whole value: %s", (answer, stated) => {
    expect(checkAnswer(answer, checklist)).toMatchObject({ stated, facts: 2 });
  });

  test("counts a Source only when the answer cites one of its Records", () => {
    expect(checkAnswer(`See ${sourceId}.R4 and src_other.`, checklist)).toMatchObject({
      cited: 1,
      sources: 2,
    });
  });

  test("names the facts an answer left out", () => {
    expect(checkAnswer("26 sessions", checklist).missed).toEqual(["pending issue"]);
  });

  test("is applied to each answer in the key", () => {
    const statedByMcp = { facts: [{ label: "third answer", anyOf: ["2"] }], sources: [] };

    const { key } = packet({ ...saved, checklist: statedByMcp }, [trials]);

    const stated = key.map((entry) => [entry.condition, entry.checklist?.stated]);
    expect(Object.fromEntries(stated)).toEqual({
      transcript: 0,
      files: 0,
      mcp: 1,
      skill: 0,
      analyze: 0,
    });
  });

  test("stays out of the blind packet", () => {
    const { blind } = packet({ ...saved, checklist }, [trials]);

    expect(JSON.stringify(blind)).not.toMatch(/pending issue|exceptions/);
  });
});

const timedOut = (condition: Condition) =>
  ({ condition, elapsedMs: 120_000, timedOut: true }) as const;

describe("a trial that timed out", () => {
  test("is listed beside the key instead of among the answers", () => {
    const group = [...trials.filter(({ condition }) => condition !== "skill"), timedOut("skill")];

    const { blind, key, timeouts } = packet(saved, [trials, group]);

    expect(Object.keys(blind.answers)).toEqual([
      "1A",
      "1B",
      "1C",
      "1D",
      "1E",
      "2A",
      "2B",
      "2C",
      "2D",
    ]);
    expect(key).toHaveLength(9);
    expect(timeouts).toEqual([{ group: 2, condition: "skill", elapsedMs: 120_000 }]);
  });

  test("leaves nothing to review if no trial answered", () => {
    expect(() => packet(saved, [conditions.map(timedOut)])).toThrow("No answers to review.");
  });
});
