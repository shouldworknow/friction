import { describe, expect, test } from "vite-plus/test";
import { assess } from "./assessment.ts";
import { conditions, type Condition } from "../conditions.ts";
import { packet } from "./packet.ts";
import { answeredTrial, reviewedPacket } from "./testing.ts";

const { blind, key, review } = reviewedPacket();
const [firstJudgment, ...otherJudgments] = review.judgments;

const assessReview = (changes: object) => assess(blind, key, { ...review, ...changes }).rows;
const changeFirstJudgment = (changes: object) => ({
  judgments: [{ ...firstJudgment, ...changes }, ...otherJudgments],
});
const prefer = (...labels: string[]) => ({
  preferences: [{ group: 1, labels, reason: "Clearest." }],
});

test("each row joins an answer's condition and citations to its judgment", () => {
  const [firstEntry] = key.key;

  expect(assess(blind, key, review).rows[0]).toEqual({
    ...firstEntry,
    ...firstJudgment,
    preferred: true,
  });
});

test("an answer can cite every Record and still lack support", () => {
  expect(assess(blind, key, review).rows[0]).toMatchObject({
    valid: blind.records.length,
    unknown: [],
    support: "partial",
  });
});

test("a review covers every repetition in the packet", () => {
  const repeated = reviewedPacket({ repeats: 3 });

  const { rows } = assess(repeated.blind, repeated.key, repeated.review);

  const preferred = rows.filter((row) => row.preferred).map(({ label }) => label);
  expect(rows).toHaveLength(3 * conditions.length);
  expect(preferred).toEqual(["1A", "1B", "2A", "2B", "3A", "3B"]);
});

test("every answer in a tie is preferred", () => {
  expect(assessReview(prefer("1A", "1B")).map((row) => row.preferred)).toEqual([
    true,
    true,
    false,
    false,
    false,
  ]);
});

test("a reviewer can prefer neither answer", () => {
  expect(assessReview(prefer()).filter((row) => row.preferred)).toEqual([]);
});

test("a review of another packet is rejected", () => {
  expect(() => assessReview({ id: "other" })).toThrow("Packet mismatch.");
});

test("a key for another packet is rejected", () => {
  expect(() => assess(blind, { ...key, id: "other" }, review)).toThrow("Packet mismatch.");
});

test("a packet without Records is rejected", () => {
  expect(() => assess({ ...blind, records: [] }, key, review)).toThrow("Invalid packet.");
});

test("a key that misses an answer is rejected", () => {
  expect(() => assess(blind, { ...key, key: key.key.slice(1) }, review)).toThrow(
    "Missing, duplicate or unexpected labels.",
  );
});

test("a packet edited after it was prepared is rejected", () => {
  expect(() => assess({ ...blind, question: "Different?" }, key, review)).toThrow(
    "Packet mismatch.",
  );
});

test.each([
  { problem: "missing", judgments: otherJudgments },
  { problem: "extra", judgments: [...review.judgments, firstJudgment] },
  { problem: "duplicated", judgments: [...otherJudgments, otherJudgments[0]] },
])("a review with a $problem judgment is rejected", ({ judgments }) => {
  expect(() => assessReview({ judgments })).toThrow("Missing, duplicate or unexpected labels.");
});

test("an excerpt must appear in the answer", () => {
  expect(() => assessReview(changeFirstJudgment({ excerpt: "invented" }))).toThrow(
    "Check excerpt and evidence for 1A",
  );
});

test("evidence must refer to a Record in the packet", () => {
  expect(() => assessReview(changeFirstJudgment({ evidence: ["R1", "R2"] }))).toThrow(
    "Check excerpt and evidence for 1A",
  );
});

test("evidence can use the complete reference", () => {
  const evidence = blind.records.map(({ ref }) => ref);

  expect(assessReview(changeFirstJudgment({ evidence }))[0]).toMatchObject({ evidence });
});

test("a short position is ambiguous when the Records come from several Sources", () => {
  const group = conditions.map((condition) => answeredTrial(condition, "Result"));
  const { blind: twoSources, key: entries } = packet(
    { records: [{ ref: "src_a.R1" }, { ref: "src_b.R1" }], question: "", expectations: [] },
    [group],
  );
  const { id } = twoSources;

  expect(() => assess(twoSources, { id, key: entries, timeouts: [] }, { ...review, id })).toThrow(
    "Check excerpt and evidence for 1A",
  );
});

test("every group needs a preference", () => {
  expect(() => assessReview({ preferences: [] })).toThrow(/preferences/);
});

test("a preference for a group that doesn't exist is rejected", () => {
  const preferences = [...review.preferences, { group: 2, labels: [], reason: "Neither." }];

  expect(() => assessReview({ preferences })).toThrow("Missing, duplicate or unexpected labels.");
});

test.each([
  { problem: "an unknown answer", labels: ["1F"] },
  { problem: "an answer twice", labels: ["1A", "1A"] },
])("a preference can't name $problem", ({ labels }) => {
  expect(() => assessReview(prefer(...labels))).toThrow("Invalid preference.");
});

test("a preference can't name an answer from another group", () => {
  const repeated = reviewedPacket({ repeats: 2 });
  const preferences = [
    { group: 1, labels: ["2A"], reason: "Clearest." },
    { group: 2, labels: [], reason: "Neither." },
  ];

  expect(() => assess(repeated.blind, repeated.key, { ...repeated.review, preferences })).toThrow(
    "Invalid preference.",
  );
});

const unchanged = { transcript: "transcript", files: "files", mcp: "mcp", skill: "skill" } as const;
const relabeled = (labels: Record<Condition, string>) =>
  key.key.map((entry) => ({ ...entry, condition: labels[entry.condition] }));

test("a key can't count a condition twice", () => {
  const entries = relabeled({ ...unchanged, mcp: "skill", analyze: "analyze" });

  expect(() => assess(blind, { ...key, key: entries }, review)).toThrow(
    "Missing or repeated condition.",
  );
});

test("a key can't pass an investigator's answer off as an Analysis", () => {
  const entries = relabeled({ ...unchanged, mcp: "analyze", analyze: "analyze" });

  expect(() => assess(blind, { ...key, key: entries }, review)).toThrow(
    "Missing or repeated condition.",
  );
});

test("an investigator's answer needs its usage and tool calls in the key", () => {
  const entries = key.key.map(({ label, condition, elapsedMs, valid, unknown }) => ({
    label,
    condition,
    elapsedMs,
    valid,
    unknown,
  }));

  expect(() => assess(blind, { ...key, key: entries }, review)).toThrow(/tools/);
});

test.each([{ valid: 2 }, { unknown: ["src_a.R1"] }])(
  "a key can't misreport an answer's citations as %j",
  (citations) => {
    const entries = key.key.map((entry) => ({ ...entry, ...citations }));

    expect(() => assess(blind, { ...key, key: entries }, review)).toThrow(
      "Inconsistent citation counts.",
    );
  },
);

describe("a group with a timeout", () => {
  const slow = reviewedPacket({ timedOut: "mcp" });
  const assessTimeouts = (timeouts: object[]) =>
    assess(slow.blind, { ...slow.key, timeouts }, slow.review);

  test("is judged on its remaining answers", () => {
    const { rows, timeouts } = assess(slow.blind, slow.key, slow.review);

    expect(rows.map(({ condition }) => condition).toSorted()).toEqual([
      "analyze",
      "files",
      "skill",
      "transcript",
    ]);
    expect(timeouts).toEqual([{ group: 1, condition: "mcp", elapsedMs: 120_000 }]);
  });

  test("can't lose the trial that timed out", () => {
    expect(() => assessTimeouts([])).toThrow("Missing or repeated condition.");
  });

  test("can't count a condition as both answered and timed out", () => {
    const answered = { group: 1, condition: "skill", elapsedMs: 120_000 };

    expect(() => assessTimeouts([...slow.key.timeouts, answered])).toThrow(
      "Missing or repeated condition.",
    );
  });
});
