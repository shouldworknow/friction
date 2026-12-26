import { expect, test } from "vite-plus/test";
import type { Finding, Moment } from "../../contract.ts";
import { evidenceAround, openedEvidence, openingFrom } from "./evidence.ts";

const finding: Finding = {
  title: "Agents ask twice",
  summary: "Two agents asked twice.",
  whatHappened: [
    {
      statement: "It asked twice.",
      cited: [
        { source: 1, records: [2, 5, 6, 8] },
        { source: 2, records: [6] },
      ],
    },
  ],
  exceptions: [],
  whyItMatters: "It costs time.",
  whatMightHelp: null,
};

const call: Moment = {
  kind: "call",
  position: 5,
  feedbackPosition: 6,
  at: null,
  hidden: 0,
  server: "harbor",
  tool: "find",
  failed: false,
  error: null,
};

test("an address opens the evidence it names, and otherwise the first", () => {
  expect(openedEvidence(finding, openingFrom({ source: "2", record: "6" }))).toEqual({
    source: 2,
    record: 6,
  });
  const first = { source: 1, record: 2 };
  expect(openedEvidence(finding, openingFrom({ source: "2", record: "5" }))).toEqual(first);
  expect(openedEvidence(finding, openingFrom({ source: "x", record: "6" }))).toEqual(first);
  expect(openedEvidence(finding, openingFrom({}))).toEqual(first);
});

test("stepping passes the response that a call already shows, but not another Source's", () => {
  expect(evidenceAround(finding, { source: 1, record: 5 }, call)).toEqual({
    previous: { source: 1, record: 2 },
    next: { source: 1, record: 8 },
  });
  expect(evidenceAround(finding, { source: 1, record: 6 }, call).previous).toEqual({
    source: 1,
    record: 2,
  });
  expect(evidenceAround(finding, { source: 1, record: 8 }, undefined).next).toEqual({
    source: 2,
    record: 6,
  });
  expect(evidenceAround(finding, { source: 2, record: 6 }, undefined).next).toBeUndefined();
});
