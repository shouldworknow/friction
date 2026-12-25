import { expect, test } from "vite-plus/test";
import { conditions } from "./conditions.ts";
import { citations, packet } from "./packet.ts";

const ref = "src_f05d53f2-4cfd-488e-b656-f5bce62e4e63.R1";
const records = [{ ref }] as const;
const saved = {
  records,
  question: "Which route?",
  expectations: ["Find the exception."],
  skill: "instructions",
};
const trials = conditions.map((condition, index) => ({
  condition,
  answer: `answer ${index}`,
  calls: [{ tool: "read_records", status: "completed", arguments: {} }],
  elapsedMs: 1,
  usage: { input_tokens: 10, output_tokens: 2 },
}));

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
    /instructions|read_records|input_tokens|transcript|files|skill/,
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
  });
});

test("answers are labeled by group and position", () => {
  const { blind } = packet(saved, [trials, trials]);

  expect(Object.keys(blind.answers)).toEqual(["1A", "1B", "1C", "1D", "2A", "2B", "2C", "2D"]);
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

  const { key } = packet(saved, [trials.map((trial) => ({ ...trial, calls }))]);

  for (const entry of key) expect(entry).toMatchObject({ tools: 3, reads: 1 });
});

test("a group with two answers for one condition is rejected", () => {
  expect(() => packet(saved, [[...trials, ...trials.slice(0, 1)]])).toThrow(
    "Incomplete condition group.",
  );
});
