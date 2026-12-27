import { expect, test } from "vite-plus/test";
import type { CitedSource, Finding, Investigation, SourceSummary } from "../../contract.ts";
import {
  beforeFullStop,
  occurrences,
  paragraphs,
  recordsCited,
  sourcesCited,
  whatIsGone,
} from "./words.ts";

const claim = (...cited: CitedSource[]) => ({ statement: "It asked twice.", cited });

const finding: Finding = {
  title: "Agents ask twice",
  summary: "Two agents asked twice.",
  whatHappened: [
    claim({ source: 3, records: [5, 6] }, { source: 1, records: [2] }),
    claim({ source: 3, records: [6, 8] }),
  ],
  exceptions: [claim({ source: 2, records: [4] }, { source: 1, records: [9] })],
  whyItMatters: "It costs time.",
  whatMightHelp: null,
};

const summary: SourceSummary = {
  id: "src",
  title: null,
  agent: "codex",
  servers: [],
  calls: 0,
  failedCalls: 0,
  startedAt: null,
};

/** Four Sources and the Finding, after some Sources were removed. */
const investigation = (...removed: number[]): Investigation => ({
  id: "inv_1",
  question: null,
  analyst: "claude",
  progress: "finished",
  startedAt: "2026-12-26T10:00:00.000Z",
  sources: [1, 2, 3, 4].map((number) => ({
    id: `src_${number}`,
    summary: removed.includes(number) ? null : summary,
  })),
  findings: [finding],
});

test("a Finding occurs in the Sources that support it, not in its exceptions", () => {
  expect(occurrences(finding, investigation())).toEqual([true, false, true, false]);
});

test("the Sources a Finding cites are in order, each with what it shows", () => {
  expect(sourcesCited(finding)).toEqual([
    { source: 1, shows: "Supports it, with an exception" },
    { source: 2, shows: "Exception" },
    { source: 3, shows: "Supports it" },
  ]);
});

test("a Record cited by two Claims is stepped to once", () => {
  expect(recordsCited(finding)).toEqual([
    { source: 3, record: 5 },
    { source: 3, record: 6 },
    { source: 1, record: 2 },
    { source: 3, record: 8 },
    { source: 2, record: 4 },
    { source: 1, record: 9 },
  ]);
});

test.for([
  ["It asked twice.", "It asked twice", "."],
  ["It asked twice. ", "It asked twice", "."],
  ["Harbor answered “No.”", "Harbor answered “No.”", ""],
  ["It waited...", "It waited...", ""],
])("citations of %s come before its full stop", ([statement, said, stop]) => {
  expect(beforeFullStop(String(statement))).toEqual({ said, stop });
});

test("what an analyst wrote keeps its paragraphs, without the empty lines", () => {
  expect(paragraphs("It cost a call.\n\nIt can cost more.\n")).toEqual([
    "It cost a call.",
    "It can cost more.",
  ]);
});

test.for([
  [[2], "One of the three cited sources was removed", " about S2"],
  [[1, 3], "Two of the three cited sources were removed", " about S1 and S3"],
  [[1, 2, 3], "Every cited source was removed", ""],
] as const)("with sources %j removed, a Finding says what can't be checked", (example) => {
  const [removed, title, what] = example;

  expect(whatIsGone(finding, investigation(...removed))).toEqual({
    title,
    meaning: `What this finding says${what} can’t be checked any more.`,
  });
});

test("a Finding says nothing of a removed Source that it doesn't cite", () => {
  expect(whatIsGone(finding, investigation(4))).toBeUndefined();
});

test("a Finding whose only Source was removed says so", () => {
  const alone = { ...finding, whatHappened: [claim({ source: 1, records: [2] })], exceptions: [] };

  expect(whatIsGone(alone, investigation(1))).toMatchObject({
    title: "The only cited source was removed",
  });
});
