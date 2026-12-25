import { existsSync, mkdtempDisposableSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { answered, installClaude } from "@friction/analysis/testing";
import { evaluationPrompt } from "../analysis/review.ts";
import { generate } from "./generate.ts";
import { run as compare } from "../comparison/cli.ts";

afterEach(() => vi.unstubAllEnvs());

const claim = (...evidence: string[]) => ({ statement: "The draft was saved.", evidence });
const findings = [{ title: "Scope", claims: [claim("TASK")] }];

function read(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

test("each Analysis is saved where the Analysis eval can build its review packet", async () => {
  using output = mkdtempDisposableSync(join(tmpdir(), "candidates-"));
  using claude = installClaude({ events: [answered({ findings })] });

  const { dir, failures } = await generate(["analysis", "2"], output.path);

  expect(readdirSync(dir).toSorted()).toEqual(["1", "2"]);
  expect(failures).toEqual([]);
  expect(evaluationPrompt(read(join(dir, "2/analysis.json")))).toContain("The draft was saved.");
  expect(claude.invocation().prompt).toContain("Investigation Goal");
});

test("a Comparison is saved with the manifest its eval requires", async () => {
  using output = mkdtempDisposableSync(join(tmpdir(), "candidates-"));
  const assessment = [claim("B.R1.PLAN", "C.R1.PLAN")];
  using claude = installClaude({
    events: [answered({ assessment, recommendation: null, findings: [] })],
  });

  const { dir, failures } = await generate(["project-count", "1"], output.path);

  expect(failures).toEqual([]);
  expect(claude.invocation().prompt).toContain("openIssuesWithoutProject");
  expect(compare(["project-count", "--prompt", join(dir, "1")])).toContain("The draft was saved.");
});

test("an Analysis that fails validation is kept as a result beside the others", async () => {
  using output = mkdtempDisposableSync(join(tmpdir(), "candidates-"));
  using claude = installClaude({
    events: [answered({ findings: [{ title: "Scope", claims: [claim("unknown")] }] })],
  });

  const { dir, failures } = await generate(["analysis", "1"], output.path);

  expect(claude.invocation().files).toEqual(["records.json"]);
  expect(failures).toEqual(["Unknown Evidence reference: unknown"]);
  expect(readFileSync(join(dir, "1/error.txt"), "utf8")).toBe(failures[0]);
  expect(existsSync(join(dir, "1/analysis.json"))).toBe(false);
});

test.each([
  [[]],
  [["unknown"]],
  [["analysis", "0"]],
  [["analysis", "6"]],
  [["analysis", "1", "x"]],
])("explains the usage for %j", async (args) => {
  using output = mkdtempDisposableSync(join(tmpdir(), "candidates-"));

  await expect(generate(args, output.path)).rejects.toThrow(/^Usage: /);
  expect(readdirSync(output.path)).toEqual([]);
});
