import { expect, test } from "vite-plus/test";
import { citations, packet } from "./review.ts";
import { conditions } from "./investigator.ts";

const ref = "src_f05d53f2-4cfd-488e-b656-f5bce62e4e63.R1";
const records = [{ ref }] as const;

test("checks distinct complete references against this Workspace without inferring support", () => {
  expect(citations("Only R1.", records)).toEqual({ valid: 0, unknown: [] });
  expect(citations(ref + ", " + ref + " and " + ref + "0.", records)).toEqual({
    valid: 1,
    unknown: [ref + "0"],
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
    answer: "answer " + i,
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
    expect(blind.answers[entry.label]).toBe("answer " + conditions.indexOf(entry.condition));
  }
  expect(() => packet(saved, [answers.slice(1)])).toThrow(/incomplete/i);
});
