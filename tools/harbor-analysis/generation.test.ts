import { existsSync, mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { analysisCiting, completed, failedTurns, installCodex } from "@friction/analysis/testing";
import { main, run } from "./cli.ts";
import { harbor } from "./harbor.ts";
import { harborComparison } from "./comparison.ts";

afterEach(() => vi.unstubAllEnvs());

const read = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));

test("a completed turn publishes the validated Findings, report and trace together", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const analysis = analysisCiting("TASK", "A draft was requested.");
  const command = {
    type: "item.completed",
    item: { type: "command_execution", command: "cat records.json" },
  };
  const events = [command, completed];
  const codex = installCodex(dir.path, {
    result: JSON.stringify(analysis),
    events: events.map((event) => JSON.stringify(event)).join("\n"),
  });

  const report = await run(["--codex"], dir.path);

  expect(read(join(dirname(report), "analysis.json"))).toEqual(analysis);
  expect(readFileSync(report, "utf8")).toContain("A draft was requested.");

  const invocation = codex.invocation();
  expect(invocation).toHaveProperty("records", harbor.records);
  expect(invocation.prompt).toContain(harbor.goal);
  expect(invocation.prompt).toContain(harbor.recordGuide);
  expect(invocation.prompt).not.toContain("R4.REF");

  const trace = read(join(dirname(report), "trace.json"));
  expect(trace).toHaveProperty("prompt", invocation.prompt);
  expect(trace).toHaveProperty("elapsedMs", expect.any(Number));
  expect(trace).toHaveProperty("events", events);
});

test("the CLI explains how to enable generation when Codex is missing", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  vi.stubEnv("PATH", dir.path);
  using error = vi.spyOn(console, "error").mockImplementation(() => {});
  const reports = join(dir.path, "reports");

  expect(await main(["--codex"], reports)).toBe(1);
  expect(error).toHaveBeenCalledExactlyOnceWith("Install Codex CLI to generate an analysis.");
  expect(existsSync(reports)).toBe(false);
});

test.each(failedTurns)("does not publish a report after %s", async (_case, reply, message) => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  installCodex(dir.path, reply);
  const reports = join(dir.path, "reports");

  await expect(run(["--codex"], reports)).rejects.toThrow(message);
  expect(existsSync(reports)).toBe(false);
});

test("compare gives the analyst the two Investigations and intended effect without the sample", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "comparison-"));
  const analysis = analysisCiting("C.R1.L12-13", "Issue summaries include remaining estimates.");
  const codex = installCodex(dir.path, { result: JSON.stringify(analysis) });
  const report = await run(["compare", "--codex"], dir.path);
  const invocation = codex.invocation();
  expect(invocation).toHaveProperty("records", harborComparison.records);
  expect(invocation.prompt).toContain(harborComparison.comparison.intent);
  expect(invocation.prompt).toContain(harbor.goal);
  expect(invocation.prompt).toContain("not paired");
  expect(invocation.prompt).toContain("distinct issues");
  expect(invocation.prompt).not.toMatch(/PLT-43|142|B\.R5|C\.R4/);
  const html = readFileSync(report, "utf8");
  expect(html).toContain(harborComparison.comparison.change);
  expect(html).toContain(harborComparison.comparison.intent);
  expect(html).toContain("remainingEstimate");
  expect(html).toContain("Codex CLI");
  expect(read(join(dirname(report), "trace.json"))).toHaveProperty("prompt", invocation.prompt);
});
