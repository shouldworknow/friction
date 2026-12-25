import { expect, test } from "vite-plus/test";
import { checkAnswer, citations, packet } from "./review.ts";
import { conditions } from "./investigator.ts";

const ref = "src_f05d53f2-4cfd-488e-b656-f5bce62e4e63.R1";
const records = [{ ref }] as const;

test("checks distinct complete references against this Workspace without inferring support", () => {
  expect(citations("Only R1.", records)).toEqual({ valid: 0, unknown: [] });
  expect(citations(`${ref}, ${ref} and ${ref}0.`, records)).toEqual({
    valid: 1,
    unknown: [`${ref}0`],
  });
});

test("reviewers see answers, Records and criteria without traces, skill text or condition labels", () => {
  const saved = {
    records,
    question: "Which route?",
    expectations: ["Find the exception."],
    skill: "instructions",
  };
  const answers = conditions.map((condition, i) => ({
    condition,
    answer: `answer ${i}`,
    calls: [{ tool: "read_records", status: "completed", arguments: {} }],
    elapsedMs: 1,
    usage: { input_tokens: 10, output_tokens: 2 },
  }));
  const { blind, key } = packet(saved, [answers]);
  expect(blind).toMatchObject({ records, expectations: saved.expectations });
  expect(JSON.stringify(blind)).not.toMatch(
    /instructions|read_records|input_tokens|transcript|files|skill/,
  );
  expect(key).toHaveLength(4);
  for (const entry of key) {
    expect(blind.answers[entry.label]).toBe(`answer ${conditions.indexOf(entry.condition)}`);
  }
  expect(() => packet(saved, [answers.slice(1)])).toThrow(/incomplete/i);
});

const source = "src_f05d53f2-4cfd-488e-b656-f5bce62e4e63";
const checklist = {
  facts: [
    { label: "slow sessions", anyOf: ["26", "twenty-six"] },
    { label: "pending issue", anyOf: ["OPS-527"] },
  ],
  sources: [{ label: "exceptions", sourceIds: [source, "src_other"] }],
};

test.each([
  ["26 of 37 sessions", 1],
  ["Twenty-six sessions", 1],
  ["OPS-527 stayed unassigned", 1],
  ["OPS-527 was one of 26.", 2],
  ["126 calls, R26, 2.26 seconds, 26.5 calls and OPS-5270", 0],
])("an answer states a fact only as a whole value: %s", (answer, stated) => {
  expect(checkAnswer(answer, checklist)).toMatchObject({ stated, facts: 2 });
});

test("an answer cites a listed Source only through one of its Records", () => {
  expect(checkAnswer(`See ${source}.R4 and src_other.`, checklist)).toMatchObject({
    cited: 1,
    sources: 2,
  });
});

test("the check names the facts an answer left out", () => {
  expect(checkAnswer("26 sessions", checklist).missed).toEqual(["pending issue"]);
});

test("answers are checked against the case's checklist, which stays out of the blind packet", () => {
  const saved = { records, question: "How often?", expectations: ["Count them."], checklist };
  const trial = { calls: [], elapsedMs: 1, usage: { input_tokens: 10, output_tokens: 2 } };
  const [first, ...others] = conditions;
  const answers = [
    { ...trial, condition: first, answer: `26 sessions, as in ${ref}` },
    ...others.map((condition) => ({ ...trial, condition, answer: "Several sessions" })),
  ];

  const { blind, key } = packet(saved, [answers]);

  expect(key.find((entry) => entry.condition === "transcript")?.checklist).toEqual({
    stated: 1,
    facts: 2,
    cited: 1,
    sources: 2,
    missed: ["pending issue"],
  });
  expect(key.find((entry) => entry.condition === "files")?.checklist).toMatchObject({ stated: 0 });
  expect(JSON.stringify(blind)).not.toMatch(/pending issue|exceptions/);
});

test("a trial that timed out leaves no answer to review and is listed beside the key", () => {
  const saved = { records, question: "Which route?", expectations: ["Find the exception."] };
  const trial = { calls: [], elapsedMs: 1, usage: { input_tokens: 10, output_tokens: 2 } };
  const [late, ...others] = conditions;
  const group = [
    { condition: late, elapsedMs: 120_000, timedOut: true as const },
    ...others.map((condition) => ({ ...trial, condition, answer: `answer by ${condition}` })),
  ];

  const { blind, key, timeouts } = packet(saved, [group]);

  expect(Object.keys(blind.answers).toSorted()).toEqual(["1A", "1B", "1C"]);
  expect(key.map((entry) => entry.condition).toSorted()).toEqual(others.toSorted());
  expect(timeouts).toEqual([{ group: 1, condition: late, elapsedMs: 120_000 }]);
});

test("a group in which every trial timed out cannot be reviewed", () => {
  const saved = { records, question: "Which route?", expectations: ["Find the exception."] };
  const group = conditions.map((condition) => ({
    condition,
    elapsedMs: 120_000,
    timedOut: true as const,
  }));

  expect(() => packet(saved, [group])).toThrow(/no answers/i);
});
