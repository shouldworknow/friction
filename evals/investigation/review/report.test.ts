import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { assess } from "./assessment.ts";
import { cases } from "../cases/cases.ts";
import { conditions } from "../conditions.ts";
import { readSuite, summarize } from "./report.ts";
import { saveResult } from "../results.ts";
import { reviewedPacket } from "./testing.ts";

const reviewed = reviewedPacket();
const { rows } = assess(reviewed.blind, reviewed.key, reviewed.review);

const mcpRows = rows.flatMap((row) => (row.condition === "mcp" ? [row] : []));
const mcpAnswer = (changes: Partial<(typeof mcpRows)[number]>) =>
  mcpRows.map((row) => ({ ...row, ...changes }));

function saveSuite(dir: string, packetFor: (caseId: string) => typeof reviewed) {
  saveResult(dir, "manifest", { repeats: 2 });
  for (const { id } of cases) {
    const { blind, key, review } = packetFor(id);
    saveResult(dir, `${id}-blind`, blind);
    saveResult(dir, `${id}-key`, key);
    saveResult(dir, `${id}-review`, review);
  }
}

const noneStrong = {
  discovery: "partial",
  accuracy: "partial",
  support: "partial",
  significance: "partial",
  usefulness: "partial",
} as const;

test.each(["discovery", "accuracy", "support", "significance", "usefulness"] as const)(
  "the summary counts strong %s apart from the other dimensions",
  (dimension) => {
    const answers = mcpAnswer({ ...noneStrong, [dimension]: "strong" });

    expect(summarize(answers)[conditions.indexOf("mcp")]).toMatchObject({
      answers: 1,
      discovery: 0,
      accuracy: 0,
      support: 0,
      significance: 0,
      usefulness: 0,
      [dimension]: 1,
    });
  },
);

test("the summary counts every preference in a tie", () => {
  const preferred = summarize(rows).filter((summary) => summary.preferred === 1);
  const tied = rows.filter(({ label }) => ["1A", "1B"].includes(label));

  expect(new Set(preferred.map(({ condition }) => condition))).toEqual(
    new Set(tied.map(({ condition }) => condition)),
  );
});

test("the summary counts answers without citations or with unknown ones", () => {
  const answers = [
    ...mcpAnswer({ valid: 1, unknown: [] }),
    ...mcpAnswer({ valid: 0, unknown: [] }),
    ...mcpAnswer({ valid: 0, unknown: ["src_a.R1", "src_a.R2"] }),
  ];

  expect(summarize(answers)[conditions.indexOf("mcp")]).toMatchObject({ uncited: 2, unknown: 1 });
});

test("the summary adds up tool calls and averages time and tokens", () => {
  const answers = [
    ...mcpAnswer({ tools: 2, elapsedMs: 1_000, input_tokens: 10, output_tokens: 3 }),
    ...mcpAnswer({ tools: 5, elapsedMs: 1_500, input_tokens: 20, output_tokens: 4 }),
  ];

  expect(summarize(answers)[conditions.indexOf("mcp")]).toMatchObject({
    tools: 7,
    meanSeconds: 1.3,
    meanInput: 15,
    meanOutput: 4,
  });
});

// The analyze command reports how long an Analysis took, and nothing about its analyst's effort.
test("the summary averages time for the analyze condition and leaves tool calls and tokens blank", () => {
  const analyzed = rows
    .filter(({ condition }) => condition === "analyze")
    .map((row) => ({ ...row, elapsedMs: 2_000 }));

  expect(summarize([...rows, ...analyzed])[conditions.indexOf("analyze")]).toMatchObject({
    answers: 2,
    meanSeconds: 1,
    tools: "",
    meanInput: "",
    meanOutput: "",
  });
});

test("the summary leaves the averages blank for a condition without answers", () => {
  const timeouts = [{ group: 1, condition: "mcp", elapsedMs: 120_000 }] as const;

  expect(summarize([], timeouts)[conditions.indexOf("mcp")]).toMatchObject({
    answers: 0,
    timedOut: 1,
    meanSeconds: "",
    meanInput: "",
    meanOutput: "",
  });
});

test("the summary adds up checklist facts and Sources", () => {
  const answers = [
    ...mcpAnswer({ checklist: { stated: 2, facts: 3, cited: 1, sources: 4, missed: ["one"] } }),
    ...mcpAnswer({ checklist: { stated: 1, facts: 1, cited: 2, sources: 2, missed: [] } }),
    ...mcpAnswer({}),
  ];

  expect(summarize(answers)[conditions.indexOf("mcp")]).toMatchObject({
    factsStated: "3/4",
    sourcesCited: "3/6",
  });
});

test("the summary leaves the checklist blank for cases without one", () => {
  expect(summarize(rows)[0]).toMatchObject({ factsStated: "", sourcesCited: "" });
});

test("the summary counts a timeout against its condition", () => {
  const timeouts = [{ group: 1, condition: "mcp", elapsedMs: 120_000 }] as const;

  const counts = summarize([], timeouts).map(({ condition, timedOut }) => [condition, timedOut]);

  expect(Object.fromEntries(counts)).toEqual({
    transcript: 0,
    files: 0,
    mcp: 1,
    skill: 0,
    analyze: 0,
  });
});

test("the suite report covers every repetition of every case", () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "review-"));
  saveSuite(dir.path, (caseId) => reviewedPacket({ question: caseId, repeats: 2 }));

  expect(readSuite(dir.path).rows).toHaveLength(cases.length * 2 * conditions.length);
});

test("a trial that timed out still counts as a repetition", () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "review-"));
  saveSuite(dir.path, (question) => reviewedPacket({ question, repeats: 2, timedOut: "mcp" }));

  const { rows: answers, timeouts } = readSuite(dir.path);

  expect(answers).toHaveLength(cases.length * 2 * (conditions.length - 1));
  expect(timeouts).toHaveLength(cases.length * 2);
});

test("the suite report rejects a missing repetition", () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "review-"));
  saveSuite(dir.path, (caseId) => reviewedPacket({ question: caseId, repeats: 1 }));

  expect(() => readSuite(dir.path)).toThrow("Incorrect number of repetitions for silent-struggle");
});

test("the suite report rejects the same packet for two cases", () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "review-"));
  const samePacket = reviewedPacket({ repeats: 2 });
  saveSuite(dir.path, () => samePacket);

  expect(() => readSuite(dir.path)).toThrow("Duplicate packet for confidently-wrong");
});
