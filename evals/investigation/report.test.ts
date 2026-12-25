import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { assess } from "./assessment.ts";
import { cases } from "./cases.ts";
import { conditions } from "./conditions.ts";
import { readSuite, summarize } from "./report.ts";
import { saveResult } from "./results.ts";
import { reviewedPacket } from "./testing.ts";

const reviewed = reviewedPacket();
const { rows } = assess(reviewed.blind, reviewed.key, reviewed.review);

const mcpAnswer = (changes: Partial<(typeof rows)[number]>) =>
  rows.filter(({ condition }) => condition === "mcp").map((row) => ({ ...row, ...changes }));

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

test("the suite report covers every repetition of every case", () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "review-"));
  saveSuite(dir.path, (caseId) => reviewedPacket({ question: caseId, repeats: 2 }));

  expect(readSuite(dir.path)).toHaveLength(cases.length * 2 * conditions.length);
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
