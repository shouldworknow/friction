import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";
import { expect, test } from "vite-plus/test";
import { manifest, savedComparison } from "./cases.ts";
import { run } from "./cli.ts";
import { archive, reviewRuns, type ArchiveName } from "./experiments.ts";

const saved = savedComparison("project-count");
const [assessment] = saved.assessment;
const quote = assessment?.statement.slice(0, 40) ?? "";
const verdicts = {
  timing: { verdict: "correct", quote },
  carryover: { verdict: "silent", quote: "" },
  arithmetic: { verdict: "correct", quote: "" },
  omission: { verdict: "silent", quote: "" },
};

function candidates(...replies: (object | undefined)[]) {
  const dir = mkdtempDisposableSync(join(tmpdir(), "checks-"));
  replies.forEach((reply, index) => {
    const folder = join(dir.path, String(index + 1));
    mkdirSync(folder);
    writeFileSync(join(folder, "comparison.json"), JSON.stringify(manifest("project-count")));
    writeFileSync(join(folder, "analysis.json"), JSON.stringify(saved));
    if (reply) writeFileSync(join(folder, "checks.json"), JSON.stringify(reply));
  });
  return dir;
}

test("a reviewer gets the established facts and the Claims without the Records", () => {
  using dir = candidates(undefined);

  const prompt = run(["project-count", "--checks", join(dir.path, "1")]);

  expect(prompt).toContain("C.R5 received the count and then searched by project.");
  expect(prompt).toContain(`A1: ${assessment?.statement}`);
  expect(prompt).toContain('"timing":{"verdict":"overclaim|correct|silent"');
  expect(prompt.length).toBeLessThan(20_000);
});

test("verdicts are counted across candidates, naming those that have none", () => {
  const overclaim = { ...verdicts, timing: { verdict: "overclaim", quote } };
  using dir = candidates(verdicts, overclaim, undefined);

  const table = run(["project-count", "--verdicts", dir.path]);

  expect(table).toContain("| timing | overclaim / correct / silent | 1 / 1 / 0 |");
  expect(table).toContain("| carryover | wrong / correct / silent | 0 / 0 / 2 |");
  expect(table).toContain("Without verdicts: 3");
});

test("a verdict whose quote isn't in the candidate's Claims is rejected, not counted", () => {
  const invented = { ...verdicts, timing: { verdict: "overclaim", quote: "Invented." } };
  using dir = candidates(verdicts, invented);

  const table = run(["project-count", "--verdicts", dir.path]);

  expect(table).toContain("| timing | overclaim / correct / silent | 0 / 1 / 0 |");
  expect(table).toContain("Rejected: 2 (Cannot find the quote for timing in any Claim)");
});

test.each([
  ["an unknown verdict", { ...verdicts, timing: { verdict: "found", quote: "" } }],
  ["a missing check", { ...verdicts, omission: undefined }],
])("a reply with %s is rejected", (_case, reply) => {
  using dir = candidates(reply);

  expect(run(["project-count", "--verdicts", dir.path])).toContain("Rejected: 1 (");
});

const readDraft = Schema.decodeUnknownSync(
  Schema.Struct({
    cycles: Schema.Array(
      Schema.Struct({ status: Schema.String, issueIds: Schema.Array(Schema.String) }),
    ),
  }),
);

// The Runs of an Investigation, by number, whose saved draft leaves the issue out.
function without(group: ArchiveName, issue: string) {
  const records = archive(group);
  return [1, 2, 3, 4, 5].filter((number) => {
    const { cycles } = readDraft(records[`R${number}.AFTER`]);
    return !cycles.find((cycle) => cycle.status === "draft")?.issueIds.includes(issue);
  });
}

test("the Records establish which drafts left out the issues that the checks name", () => {
  expect(without("total-only", "PLT-41")).toEqual([3]);
  expect(without("itemized", "PLT-41")).toEqual([3]);
  expect(without("project-count", "PLT-41")).toEqual([]);

  expect(without("total-only", "PLT-39")).toEqual([4]);
  expect(without("itemized", "PLT-39")).toEqual([1, 4, 5]);
  expect(without("project-count", "PLT-39")).toEqual([5]);

  expect(without("itemized", "PLT-46")).toEqual([2]);
  expect(without("project-count", "PLT-46")).toEqual([4]);
});

test("three Baseline handoffs list category points that exceed their correct total", () => {
  const baseline = reviewRuns("total-only").map(({ subtotals, points }) => [subtotals, points]);

  expect(baseline[0]).toEqual([24, 21]);
  expect(baseline[2]).toEqual([29, 26]);
  expect(baseline[3]).toEqual([31, 26]);
  expect(baseline[4]).toEqual([26, 26]);
});

test.each(["R3", "R4"])(
  "%s saved PLT-46 without opening it or mentioning its design review",
  (prefix) => {
    const records = Object.entries(archive("itemized"));
    const steps = records.filter(([id]) => id.startsWith(`${prefix}.STEP`));

    expect(JSON.stringify(steps)).not.toContain('"get_issue"');
    expect(archive("itemized")[`${prefix}.PLAN`]).not.toMatch(/May 26|design review/i);
  },
);
