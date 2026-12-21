import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { manifest, savedComparison } from "./cases.ts";
import { run } from "./cli.ts";

test("a fresh Comparison must use the chosen Investigations in order and the same developer brief", () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "comparison-"));
  const file = join(dir.path, "comparison.json");
  const input = manifest("project-count");
  writeFileSync(join(dir.path, "analysis.json"), JSON.stringify(savedComparison("project-count")));
  writeFileSync(file, JSON.stringify(input));
  const args = ["project-count", "--prompt", dir.path];
  expect(run(args)).toMatch(/^Evaluation id: /);
  expect(() => run(["itemized", "--prompt", dir.path])).toThrow(/match/);
  for (const other of [
    { ...input, after: input.baseline },
    { ...input, intent: "Something else" },
    { ...input, finding: "Another prompt" },
  ]) {
    writeFileSync(file, JSON.stringify(other));
    expect(() => run(args)).toThrow(/match/);
  }
});

test("the saved contrast separates accurate outcomes from an unwarranted decision", () => {
  const output = run(["project-count"]);
  expect(output).toContain("| Both promised fixes saved | 2/5 | 4/5 |");
  expect(output).toContain("| outcome | sound | sound |");
  expect(output).toContain("| timing | sound | misleading |");
  expect(output).toContain("| decision | sound | misleading |");
  expect(output).toContain("The new count prompted");
  expect(output).toContain("C.R5.TURN2");
  expect(run(["itemized"])).toContain("| Exact handoff issue lists | 2/5 | 5/5 |");
});

const path = (name: string) => join(import.meta.dirname, "cases", name + ".review.json");

test("a fresh review is compared with the saved review for the same case", () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "comparison-"));
  writeFileSync(join(dir.path, "comparison.json"), JSON.stringify(manifest("project-count")));
  writeFileSync(join(dir.path, "analysis.json"), JSON.stringify(savedComparison("project-count")));

  const report = run(["project-count", dir.path, path("project-count")]);
  expect(report).toContain("| Question | Saved | Candidate |");
  expect(report).toContain("| A1 | 1/5 + 1/5 | 5/5 + 5/5 |");
  expect(report).not.toContain("The new count prompted");
  expect(() => run(["project-count", dir.path, path("itemized")])).toThrow(/different input/);
  expect(() => run(["unknown"])).toThrow(/Usage/);
  expect(() => run(["itemized", "--prompt"])).toThrow(/Usage/);
  expect(run(["itemized", "--command"])).toContain("--baseline examples/harbor/records/total-only");
});
