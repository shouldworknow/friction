import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { loadCompleted } from "@friction/harbor/records";
import { manifest, savedComparison, type Experiment } from "./cases.ts";
import { run } from "./cli.ts";
import { directory } from "./experiments.ts";

function reviewFile(name: Experiment) {
  return join(import.meta.dirname, "cases", `${name}.review.json`);
}

function writeCandidate(dir: string) {
  const comparison = manifest("project-count");
  const analysis = savedComparison("project-count");

  writeFileSync(join(dir, "comparison.json"), JSON.stringify(comparison));
  writeFileSync(join(dir, "analysis.json"), JSON.stringify(analysis));
}

test("the saved contrast separates accurate outcomes from an unwarranted decision", () => {
  const output = run(["project-count"]);

  expect(output).toContain("| Correct headline totals | 5/5 | 5/5 |");
  expect(output).toContain("| Both promised fixes saved | 2/5 | 4/5 |");
  expect(output).toContain("| Calls | 48 | 47 |");
  expect(output).toContain("| outcome | sound | sound |");
  expect(output).toContain("| timing | sound | misleading |");
  expect(output).toContain("| decision | sound | misleading |");

  expect(output).toContain("The new count prompted");
  expect(output).toContain("C.R5.TURN2");
});

test("the itemized case compares handoffs against the total-only confirmation", () => {
  expect(run(["itemized", "--command"])).toContain("--baseline examples/harbor/records/total-only");
  expect(run(["itemized"])).toContain("| Exact handoff issue lists | 2/5 | 5/5 |");
});

test("a fresh Comparison must use the chosen Investigations in order and the same developer brief", () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "comparison-"));
  writeCandidate(dir.path);

  const args = ["project-count", "--prompt", dir.path];
  expect(run(args)).toMatch(/^Evaluation id: /);
  expect(() => run(["itemized", "--prompt", dir.path])).toThrow(/match/);

  const expected = manifest("project-count");
  expect(expected).toMatchObject({
    baseline: { prefix: "B.", sha256: loadCompleted(directory("itemized")).sha256 },
    after: { prefix: "C.", sha256: loadCompleted(directory("project-count")).sha256 },
  });
  for (const mismatch of [
    { ...expected, after: expected.baseline },
    { ...expected, baseline: expected.after, after: expected.baseline },
    { ...expected, intent: "Something else" },
    { ...expected, finding: "Another prompt" },
  ]) {
    writeFileSync(join(dir.path, "comparison.json"), JSON.stringify(mismatch));
    expect(() => run(args)).toThrow(/match/);
  }
});

test("a fresh review is compared with the saved review for the same case", () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "comparison-"));
  writeCandidate(dir.path);

  const report = run(["project-count", dir.path, reviewFile("project-count")]);

  expect(report).toContain("| Question | Saved | Candidate |");
  expect(report).toContain("| A1 | 5/5 + 5/5 | 1/5 + 1/5 | 5/5 + 5/5 |");
  expect(report).not.toContain("The new count prompted");
  expect(() => run(["project-count", dir.path, reviewFile("itemized")])).toThrow(/different input/);
});

test("citations are counted for a candidate that has no review yet", () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "comparison-"));
  writeCandidate(dir.path);

  const output = run(["project-count", "--citations", dir.path]);

  expect(output).toContain("| Claim | Runs | Handoffs | Saved states | Steps | Turns |");
  expect(output).toContain("| A1 | 5/5 + 5/5 | 1/5 + 1/5 | 5/5 + 5/5 |");
  expect(output).not.toContain("| Question |");
});

test("unknown cases and incomplete commands show usage", () => {
  expect(() => run(["unknown"])).toThrow(/Usage/);
  expect(() => run(["itemized", "--prompt"])).toThrow(/Usage/);
});
